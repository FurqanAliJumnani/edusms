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
        fees:    { title: 'Fees',              render: renderFees }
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
        cfg.render();
    }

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
                <div class="card card-courses" onclick="navigateTo('courses')" style="cursor:pointer;">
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

                <div class="card card-library">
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

                <div class="card card-fees" onclick="navigateTo('fees')" style="cursor:pointer;">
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
    }

    // ============================================================
    //  COURSES PAGE (Tab bar: Student | Course)
    // ============================================================
    let coursesSubPage = 'student';

    function renderCoursesPage() {
        mainContent.innerHTML = `
            <div class="tab-bar">
                <button class="tab-btn ${coursesSubPage === 'student' ? 'active' : ''}" data-tab="student">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/>
                    </svg>
                    Student
                </button>
                <button class="tab-btn ${coursesSubPage === 'course' ? 'active' : ''}" data-tab="course">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>
                    </svg>
                    Course
                </button>
            </div>
            <div id="coursesSubContent"></div>
        `;

        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', function () {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                this.classList.add('active');
                coursesSubPage = this.dataset.tab;
                renderSubPage();
            });
        });

        renderSubPage();
    }

    function renderSubPage() {
        if (coursesSubPage === 'student') {
            renderStudentManagement();
        } else {
            renderCourseManagement();
        }
    }

    // ============================================================
    //  STUDENT MANAGEMENT
    // ============================================================
    let studentData = [];
    let courseOptions = [];

    async function renderStudentManagement() {
        const sub = document.getElementById('coursesSubContent');
        sub.innerHTML = `
            <div class="page-section">
                <div class="section-toolbar">
                    <h3>Students</h3>
                    <div class="btn-group">
                        <button class="btn btn-primary" id="uploadExcelBtn">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                            </svg>
                            Upload Excel
                        </button>
                        <button class="btn btn-success" id="manualAddBtn">
                            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                                <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
                            </svg>
                            Manual Add
                        </button>
                    </div>
                </div>

                <div class="filter-bar">
                    <div class="search-wrapper">
                        <svg class="search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                        </svg>
                        <input type="text" id="studentSearch" class="filter-input" placeholder="Search by name, father name, or phone...">
                    </div>
                    <select id="courseFilter" class="filter-select">
                        <option value="">All Courses</option>
                    </select>
                </div>

                <div class="table-wrapper">
                    <table class="data-table">
                        <colgroup>
                            <col style="width:2%"><col style="width:11%"><col style="width:9%"><col style="width:6%"><col style="width:3%"><col style="width:8%"><col style="width:8%"><col style="width:9%"><col style="width:10%"><col style="width:5%"><col style="width:5%"><col style="width:5%"><col style="width:6%"><col style="width:6%"><col style="width:7%">
                        </colgroup>
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Student Name</th>
                                <th>Father Name</th>
                                <th>Education</th>
                                <th>Age</th>
                                <th>WhatsApp</th>
                                <th>Parents WhatsApp</th>
                                <th>Address</th>
                                <th>Course</th>
                                <th>Duration</th>
                                <th>Adm. Fee</th>
                                <th>Waiver</th>
                                <th>Enroll Date</th>
                                <th>Comp. Date</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody id="studentTableBody">
                            <tr><td colspan="15" class="empty-cell">Loading...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- Excel Upload Modal -->
            <div class="modal-overlay" id="excelModal" style="display:none;">
                <div class="modal">
                    <div class="modal-header">
                        <h3>Upload Excel File</h3>
                        <button class="modal-close" onclick="document.getElementById('excelModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <p style="margin-bottom:1rem;color:var(--gray-500);">Upload a .xlsx or .xls file with columns matching the student fields.</p>
                        <div class="file-drop-zone" id="fileDropZone">
                            <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="1.5">
                                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                            </svg>
                            <p>Drag & drop your Excel file here, or <strong>browse</strong></p>
                            <input type="file" id="fileInput" accept=".xlsx,.xls" style="display:none;">
                        </div>
                        <div id="excelPreview" style="display:none;margin-top:1rem;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('excelModal').style.display='none'">Cancel</button>
                        <button class="btn btn-primary" id="confirmExcelBtn" style="display:none;">Import Students</button>
                    </div>
                </div>
            </div>

            <!-- Manual Add Modal -->
            <div class="modal-overlay" id="manualModal" style="display:none;">
                <div class="modal modal-lg">
                    <div class="modal-header">
                        <h3>Add Student Manually</h3>
                        <button class="modal-close" onclick="document.getElementById('manualModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <form id="studentForm" class="modal-form">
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
                                    <label>Current Education</label>
                                    <input type="text" name="current_education" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Age</label>
                                    <input type="number" name="age" class="form-input" min="1" max="120">
                                </div>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>WhatsApp Number</label>
                                    <input type="text" name="whatsapp_number" class="form-input">
                                </div>
                                <div class="form-group">
                                    <label>Parents WhatsApp Number</label>
                                    <input type="text" name="parents_whatsapp_number" class="form-input">
                                </div>
                            </div>
                            <div class="form-group">
                                <label>Address</label>
                                <textarea name="address" class="form-input" rows="2"></textarea>
                            </div>
                            <div class="form-row">
                                <div class="form-group">
                                    <label>Course *</label>
                                    <select name="course_id" class="form-input" id="manualCourseSelect" required>
                                        <option value="">Select Course</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label>Duration</label>
                                    <input type="text" name="duration" class="form-input" id="manualDuration" readonly placeholder="Auto-fills from course">
                                </div>
                            </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>Admission Fee (Rs)</label>
                        <input type="number" name="admission_fee" class="form-input" step="0.01" min="0">
                    </div>
                    <div class="form-group">
                        <label>Admission Waiver (Rs)</label>
                        <input type="number" name="admission_waiver" class="form-input" step="0.01" min="0">
                    </div>
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label>Monthly Fee (Rs) <span style="color:var(--gray-400);font-weight:400;font-size:.75rem;">(leave empty to use course default)</span></label>
                        <input type="number" name="base_fee" class="form-input" step="0.01" min="0" placeholder="Auto from course">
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
                        <div id="manualFormMsg" class="form-message" style="display:none;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('manualModal').style.display='none'">Cancel</button>
                        <button class="btn btn-primary" id="saveStudentBtn">Save Student</button>
                    </div>
                </div>
            </div>
        `;

        // Load courses for dropdowns
        await loadCourseOptions();

        // Populate course filter and manual form dropdown
        populateCourseDropdowns();

        // Load student data
        await loadStudentData();

        // Event listeners
        document.getElementById('uploadExcelBtn').addEventListener('click', () => {
            document.getElementById('excelModal').style.display = 'flex';
        });
        document.getElementById('manualAddBtn').addEventListener('click', () => {
            document.getElementById('manualModal').style.display = 'flex';
            document.getElementById('studentForm').reset();
            document.getElementById('manualDuration').value = '';
            document.getElementById('manualFormMsg').style.display = 'none';
        });
        document.getElementById('studentSearch').addEventListener('input', filterStudentTable);
        document.getElementById('courseFilter').addEventListener('change', filterStudentTable);

        // Manual form course dropdown auto-fills duration
        const sel = document.getElementById('manualCourseSelect');
        if (sel) {
            sel.addEventListener('change', function () {
                const c = courseOptions.find(co => co.id == this.value);
                document.getElementById('manualDuration').value = c ? c.duration : '';
            });
        }

        // Save student button
        document.getElementById('saveStudentBtn').addEventListener('click', saveManualStudent);

        // Excel upload
        setupExcelUpload();
    }

    function populateCourseDropdowns() {
        // Filter dropdown
        const filterSel = document.getElementById('courseFilter');
        if (filterSel) {
            filterSel.innerHTML = '<option value="">All Courses</option>';
            courseOptions.forEach(c => {
                filterSel.innerHTML += `<option value="${c.id}">${c.name} (${c.code})</option>`;
            });
        }

        // Manual form dropdown
        const manualSel = document.getElementById('manualCourseSelect');
        if (manualSel) {
            manualSel.innerHTML = '<option value="">Select Course</option>';
            courseOptions.forEach(c => {
                manualSel.innerHTML += `<option value="${c.id}">${c.name} (${c.code})</option>`;
            });
        }

        // Fee type filter — append course options
        const feeTypeSel = document.getElementById('feeTypeFilter');
        if (feeTypeSel) {
            const currentVal = feeTypeSel.value;
            feeTypeSel.innerHTML = '<option value="all">All Types</option><option value="library">Library Students</option>';
            courseOptions.forEach(c => {
                feeTypeSel.innerHTML += `<option value="${c.id}">${c.name} (${c.code})</option>`;
            });
            feeTypeSel.value = currentVal;
        }

    }

    async function loadCourseOptions() {
        try {
            const resp = await fetch('php/courses.php');
            const data = await resp.json();
            if (data.success) courseOptions = data.courses || [];
        } catch (_) { courseOptions = []; }
    }

    async function loadStudentData() {
        const tbody = document.getElementById('studentTableBody');
        if (!tbody) return;
        try {
            const resp = await fetch('php/students.php');
            const data = await resp.json();
            if (data.success) {
                studentData = data.students || [];
                renderStudentTable();
            } else {
                tbody.innerHTML = '<tr><td colspan="15" class="empty-cell">Failed to load data.</td></tr>';
            }
        } catch (_) {
            tbody.innerHTML = '<tr><td colspan="15" class="empty-cell">Error loading data.</td></tr>';
        }
    }

    function renderStudentTable() {
        const tbody = document.getElementById('studentTableBody');
        if (!tbody) return;
        const search = (document.getElementById('studentSearch')?.value || '').toLowerCase();
        const courseFilter = document.getElementById('courseFilter')?.value || '';

        let filtered = studentData;
        if (courseFilter) {
            filtered = filtered.filter(s => s.course_id == courseFilter);
        }
        if (search) {
            filtered = filtered.filter(s =>
                (s.student_name || '').toLowerCase().includes(search) ||
                (s.father_name || '').toLowerCase().includes(search) ||
                (s.whatsapp_number || '').includes(search)
            );
        }

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="15" class="empty-cell">No students found.</td></tr>';
            return;
        }

        tbody.innerHTML = filtered.map((s, i) => `
            <tr>
                <td>${i + 1}</td>
                <td><strong>${escHtml(s.student_name)}</strong></td>
                <td>${escHtml(s.father_name)}</td>
                <td>${escHtml(s.current_education)}</td>
                <td>${s.age || '-'}</td>
                <td>${escHtml(s.whatsapp_number) || '-'}</td>
                <td>${escHtml(s.parents_whatsapp_number) || '-'}</td>
                <td title="${escHtml(s.address)}">${(s.address || '').substring(0, 30)}${(s.address || '').length > 30 ? '...' : ''}</td>
                <td><span class="course-badge" style="background:${getCourseColor(s.course_name)}">${s.course_code}</span> ${escHtml(s.course_name)}</td>
                <td>${s.duration || '-'}</td>
                <td>Rs ${parseFloat(s.admission_fee || 0).toFixed(2)}</td>
                <td>Rs ${parseFloat(s.admission_waiver || 0).toFixed(2)}</td>
                <td>${s.enroll_date || '-'}</td>
                <td>${s.completion_date || '-'}</td>
                <td>
                    <button class="btn btn-danger btn-sm" onclick="deleteStudent(${s.id})" title="Delete">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                        </svg>
                    </button>
                </td>
            </tr>
        `).join('');
    }

    function filterStudentTable() { renderStudentTable(); }

    // Delete student (exposed globally for onclick)
    window.deleteStudent = async function (id) {
        if (!confirm('Delete this student record?')) return;
        try {
            const resp = await fetch('php/students.php?id=' + id, { method: 'DELETE' });
            const data = await resp.json();
            if (data.success) {
                studentData = studentData.filter(s => s.id != id);
                renderStudentTable();
                showToast('Student deleted.');
            } else {
                showToast('Failed to delete: ' + (data.message || ''), 'error');
            }
        } catch (_) {
            showToast('Error deleting student.', 'error');
        }
    };

    async function saveManualStudent() {
        const form = document.getElementById('studentForm');
        const fd = new FormData(form);
        const data = {};
        fd.forEach((v, k) => { data[k] = v; });

        if (!data.student_name || !data.course_id) {
            showFormMsg('Student name and course are required.', 'error');
            return;
        }

        try {
            const resp = await fetch('php/students.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await resp.json();
            if (result.success) {
                document.getElementById('manualModal').style.display = 'none';
                showToast('Student added successfully!');
                await loadStudentData();
            } else {
                showFormMsg(result.message || 'Failed to add student.', 'error');
            }
        } catch (_) {
            showFormMsg('Connection error.', 'error');
        }
    }

    function showFormMsg(msg, type) {
        const el = document.getElementById('manualFormMsg');
        if (!el) return;
        el.textContent = msg;
        el.style.display = 'block';
        el.style.color = type === 'error' ? 'var(--danger)' : 'var(--success)';
    }

    // ---------- EXCEL UPLOAD ----------
    function setupExcelUpload() {
        const dropZone = document.getElementById('fileDropZone');
        const fileInput = document.getElementById('fileInput');
        if (!dropZone) return;

        dropZone.addEventListener('click', () => fileInput.click());
        dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
        dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
        dropZone.addEventListener('drop', e => {
            e.preventDefault();
            dropZone.classList.remove('dragover');
            if (e.dataTransfer.files.length) handleExcelFile(e.dataTransfer.files[0]);
        });
        fileInput.addEventListener('change', () => {
            if (fileInput.files.length) handleExcelFile(fileInput.files[0]);
        });
    }

    function handleExcelFile(file) {
        const reader = new FileReader();
        reader.onload = function (e) {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const sheet = workbook.Sheets[workbook.SheetNames[0]];
                const rows = XLSX.utils.sheet_to_json(sheet);

                if (!rows.length) {
                    showToast('Excel file is empty.', 'error');
                    return;
                }

                // Map columns (case-insensitive, flexible)
                const parsed = rows.map(row => ({
                    student_name:            row['Student Name'] || row['student_name'] || row['StudentName'] || '',
                    father_name:             row['Father Name'] || row['father_name'] || row['FatherName'] || '',
                    current_education:       row['Current Education'] || row['current_education'] || row['CurrentEducation'] || '',
                    age:                     parseInt(row['Age'] || row['age'] || 0),
                    whatsapp_number:         row['WhatsApp Number'] || row['whatsapp_number'] || row['WhatsAppNumber'] || row['whatsapp'] || '',
                    parents_whatsapp_number: row['Parents WhatsApp Number'] || row['parents_whatsapp_number'] || row['ParentsWhatsAppNumber'] || '',
                    address:                 row['Address'] || row['address'] || '',
                    course:                  row['Course'] || row['course'] || '',
                    duration:                row['Duration'] || row['duration'] || '',
                    admission_fee:           parseFloat(row['Admission Fee'] || row['admission_fee'] || row['AdmissionFee'] || 0),
                    admission_waiver:        parseFloat(row['Admission Waiver'] || row['admission_waiver'] || row['AdmissionWaiver'] || 0),
                    enroll_date:             formatExcelDate(row['Enroll Date'] || row['enroll_date'] || row['EnrollDate'] || ''),
                    completion_date:         formatExcelDate(row['Completion Date'] || row['completion_date'] || row['CompletionDate'] || '')
                }));

                // Show preview
                const preview = document.getElementById('excelPreview');
                preview.style.display = 'block';
                preview.innerHTML = `
                    <p style="margin-bottom:.5rem;color:var(--gray-500);">Found <strong>${parsed.length}</strong> record(s). Preview:</p>
                    <div class="table-wrapper" style="max-height:200px;overflow-y:auto;">
                        <table class="data-table">
                            <thead><tr><th>#</th><th>Name</th><th>Course</th><th>Fee</th></tr></thead>
                            <tbody>${parsed.slice(0, 10).map((r, i) => `
                                <tr><td>${i+1}</td><td>${escHtml(r.student_name)}</td><td>${escHtml(r.course)}</td><td>Rs ${r.admission_fee.toFixed(2)}</td></tr>
                            `).join('')}${parsed.length > 10 ? `<tr><td colspan="4" style="text-align:center;color:var(--gray-400)">... and ${parsed.length - 10} more</td></tr>` : ''}</tbody>
                        </table>
                    </div>
                `;

                // Store for import
                window._excelData = parsed;

                const confirmBtn = document.getElementById('confirmExcelBtn');
                confirmBtn.style.display = 'inline-flex';
                confirmBtn.onclick = () => importExcelStudents(parsed);

            } catch (err) {
                showToast('Error reading file: ' + err.message, 'error');
            }
        };
        reader.readAsArrayBuffer(file);
    }

    async function importExcelStudents(parsed) {
        // Map course names to IDs
        const batch = parsed.map(row => {
            const matched = courseOptions.find(c =>
                c.name.toLowerCase() === (row.course || '').toLowerCase() ||
                c.code.toLowerCase() === (row.course || '').toLowerCase()
            );
            return {
                ...row,
                course_id: matched ? matched.id : (courseOptions[0] ? courseOptions[0].id : 1),
                duration: row.duration || (matched ? matched.duration : '')
            };
        });

        try {
            const resp = await fetch('php/students.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ batch })
            });
            const data = await resp.json();
            if (data.success) {
                document.getElementById('excelModal').style.display = 'none';
                showToast(data.message || 'Import complete!');
                await loadStudentData();
            } else {
                showToast('Import failed: ' + (data.message || ''), 'error');
            }
        } catch (_) {
            showToast('Connection error during import.', 'error');
        }
    }

    function formatExcelDate(val) {
        if (!val) return null;
        // If it's a number (Excel serial date)
        if (typeof val === 'number') {
            const d = new Date((val - 25569) * 86400 * 1000);
            return d.toISOString().split('T')[0];
        }
        // If it's already a string
        const d = new Date(val);
        if (!isNaN(d.getTime())) return d.toISOString().split('T')[0];
        return val;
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
        `;

        document.getElementById('addCourseBtn').addEventListener('click', () => {
            document.getElementById('addCourseModal').style.display = 'flex';
            document.getElementById('courseForm').reset();
            document.getElementById('courseFormMsg').style.display = 'none';
        });
        document.getElementById('saveCourseBtn').addEventListener('click', saveCourse);

        await loadCourseManagementData();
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
        tbody.innerHTML = courseManagementData.map(c => `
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
                            <col style="width:2%"><col style="width:11%"><col style="width:9%"><col style="width:6%"><col style="width:3%"><col style="width:7%"><col style="width:7%"><col style="width:8%"><col style="width:9%"><col style="width:5%"><col style="width:5%"><col style="width:5%"><col style="width:5%"><col style="width:5%"><col style="width:5%"><col style="width:8%">
                        </colgroup>
                        <thead><tr>
                            <th>#</th><th>Student Name</th><th>Father Name</th><th>Education</th><th>Age</th><th>WhatsApp</th><th>Parents WhatsApp</th><th>Address</th><th>Program</th><th>Duration</th><th>Adm. Fee</th><th>Waiver</th><th>Base Fee</th><th>Enroll Date</th><th>Comp. Date</th><th>Action</th>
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
                            <col style="width:2%"><col style="width:11%"><col style="width:9%"><col style="width:8%"><col style="width:10%"><col style="width:8%"><col style="width:10%"><col style="width:6%"><col style="width:6%"><col style="width:5%"><col style="width:5%"><col style="width:6%"><col style="width:6%"><col style="width:5%"><col style="width:5%"><col style="width:8%">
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
                                <th>Admission (Rs)</th>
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

            <div class="page-section">
                <div class="section-toolbar">
                    <h3>All Fee Records</h3>
                    <button class="btn btn-primary" id="feeReportBtn">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
                        </svg>
                        Report
                    </button>
                    <button class="btn btn-warning" id="bulkChallanBtn">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>
                        </svg>
                        Bulk Challan
                    </button>
                </div>

                <div class="filter-bar">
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
                            <col style="width:3%"><col style="width:14%"><col style="width:11%"><col style="width:8%"><col style="width:10%"><col style="width:13%"><col style="width:7%"><col style="width:7%"><col style="width:7%"><col style="width:7%"><col style="width:7%"><col style="width:7%"><col style="width:6%"><col style="width:8%">
                        </colgroup>
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Student Name</th>
                                <th>Father Name</th>
                                <th>Education</th>
                                <th>Parents WhatsApp</th>
                                <th>Course</th>
                                <th>Fees (Rs)</th>
                                <th>Duration</th>
                                <th>Enroll Date</th>
                                <th>Last Paid Month</th>
                                <th>Current Paid Month</th>
                                <th>Completion Date</th>
                                <th>Status</th>
                                <th>Action</th>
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
            <!-- Bulk Challan Preview (simple) -->
            <div class="modal-overlay" id="bulkChallanModal" style="display:none;">
                <div class="modal">
                    <div class="modal-header">
                        <h3>
                            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:middle;margin-right:6px;">
                                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
                            </svg>
                            Bulk Challan Preview
                        </h3>
                        <button class="modal-close" onclick="document.getElementById('bulkChallanModal').style.display='none'">&times;</button>
                    </div>
                    <div class="modal-body">
                        <div style="padding:.75rem;background:var(--gray-100);border-radius:.375rem;margin-bottom:.75rem;">
                            <div style="font-size:.9rem;font-weight:600;margin-bottom:.5rem;">Total Students: <span id="bulkTotalCount">0</span></div>
                            <div style="font-size:.8rem;color:var(--gray-500);line-height:1.6;">
                                <div>Generated By: <span id="bulkGeneratedBy"></span></div>
                                <div>Designation: <span id="bulkDesignation"></span></div>
                                <div>Date & Time: <span id="bulkDateTime"></span></div>
                            </div>
                        </div>
                        <div style="font-size:.8rem;color:var(--gray-500);">
                            <label><input type="checkbox" id="bulkIncludeAdmission" checked> Include admission fee in challans</label>
                        </div>
                        <div id="bulkFormMsg" class="form-message" style="display:none;"></div>
                    </div>
                    <div class="modal-footer">
                        <button class="btn btn-secondary" onclick="document.getElementById('bulkChallanModal').style.display='none'">Cancel</button>
                        <button class="btn btn-warning" id="bulkPrintBtn">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>
                            </svg>
                            Print Challans
                        </button>
                        <button class="btn btn-success" id="bulkExportBtn">
                            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
                            </svg>
                            Export PDF
                        </button>
                    </div>
                </div>
            </div>
        `;

        // Cache course data for filter dropdown
        (async function () {
            await loadCourseOptions();
            populateCourseDropdowns();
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

        // Bulk Challan — uses current fee table filters
        document.getElementById('bulkChallanBtn').addEventListener('click', function () {
            var search = document.getElementById('feeSearch').value;
            var courseId = document.getElementById('feeTypeFilter').value;
            var activeStatusBtn = document.querySelector('#feeStatusBtnGroup .active-paid, #feeStatusBtnGroup .active-unpaid');
            var feeStatus = activeStatusBtn ? activeStatusBtn.dataset.status : '';

            var params = [];
            if (courseId && courseId !== 'all') params.push('course_id=' + encodeURIComponent(courseId));
            if (search) params.push('search=' + encodeURIComponent(search));
            if (feeStatus) params.push('fee_status=' + encodeURIComponent(feeStatus));

            var url = 'php/bulk_challan.php' + (params.length ? '?' + params.join('&') : '');

            document.getElementById('bulkFormMsg').style.display = 'none';
            document.getElementById('bulkChallanModal').style.display = 'flex';
            document.getElementById('bulkTotalCount').textContent = 'Loading...';
            document.getElementById('bulkGeneratedBy').textContent = admin.full_name || admin.username || 'Administrator';
            document.getElementById('bulkDesignation').textContent = admin.role || 'N/A';
            document.getElementById('bulkDateTime').textContent = new Date().toLocaleString();

            fetch(url)
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (!data.success || !data.students) {
                        document.getElementById('bulkTotalCount').textContent = '0';
                        showToast('Error loading data.', 'error');
                        return;
                    }
                    window._bulkStudents = data.students;
                    document.getElementById('bulkTotalCount').textContent = data.students.length;
                })
                .catch(function () {
                    document.getElementById('bulkTotalCount').textContent = 'Error';
                    showToast('Network error.', 'error');
                });
        });

        document.getElementById('bulkPrintBtn').addEventListener('click', function () {
            var students = window._bulkStudents || [];
            if (students.length === 0) { showToast('No students to print.', 'error'); return; }
            document.getElementById('bulkChallanModal').style.display = 'none';
            generateBulkChallanPdf(students, 'print');
        });

        document.getElementById('bulkExportBtn').addEventListener('click', function () {
            var students = window._bulkStudents || [];
            if (students.length === 0) { showToast('No students to export.', 'error'); return; }
            document.getElementById('bulkChallanModal').style.display = 'none';
            generateBulkChallanPdf(students, 'export');
        });

        // Load stats + student data
        loadFeeStats();
        loadFeeStudents();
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
                const isCompleted = s.completion_date && new Date(s.completion_date) < new Date();
                if (isCompleted) return false;
                const status = s.current_status || '';
                if (statusFilter === 'paid') return status === 'paid';
                return status !== 'paid';
            });
        }

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="14" class="empty-cell">No students match this filter.</td></tr>';
            return;
        }

        const currentMonth = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

        tbody.innerHTML = filtered.map((s, i) => {
            const isCompleted = s.completion_date && new Date(s.completion_date) < new Date();
            const displayMonth = isCompleted ? (s.last_paid_month || '-') : (s.current_paid_month || currentMonth);
            const displayStatus = isCompleted ? null : (s.current_status || 'unpaid');
            const isPaid = displayStatus === 'paid';

            const statusHtml = isCompleted
                ? '<span class="status-badge" style="background:#e5e7eb;color:#6b7280;">Completed</span>'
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
                    <td>Rs ${s.base_fee ? parseFloat(s.base_fee).toFixed(2) : '0.00'}</td>
                    <td>${s.duration || '-'}</td>
                    <td>${s.enroll_date || '-'}</td>
                    <td>${escHtml(s.last_paid_month) || '-'}</td>
                    <td>${monthHtml}</td>
                    <td>${s.completion_date || '-'}</td>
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
            admissionFee = Math.max(0, parseFloat(s.admission_fee || 0) - parseFloat(s.admission_waiver || 0));
        } else if (s.student_type === 'library') {
            const admFee = parseFloat(s.admission_fee || 0);
            const admWaiver = parseFloat(s.admission_fee_waiver || 0);
            admissionFee = admFee > 0 ? Math.max(0, admFee - admWaiver) : 0;
        } else {
            // degree or candidate
            admissionFee = Math.max(0, parseFloat(s.admission_fee || 0) - parseFloat(s.admission_waiver || 0));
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

        // Compute admission fee same as openFeeModal
        var admFee = 0;
        if (s.student_type === 'course') {
            admFee = parseFloat(s.admission_fee || 0) - parseFloat(s.admission_waiver || 0);
        } else if (s.student_type === 'library') {
            var aFee = parseFloat(s.admission_fee || 0);
            var aWvr = parseFloat(s.admission_fee_waiver || 0);
            admFee = aFee > 0 ? Math.max(0, aFee - aWvr) : aWvr;
        } else {
            admFee = parseFloat(s.admission_fee || 0) - parseFloat(s.admission_waiver || 0);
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
        } else {
            params += '&degree_student_id=' + s.source_id;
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
                    doc.text('Due: 10th each month', pageW - margin - 2, y + 17, { align: 'right' });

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
    //  BULK CHALLAN FUNCTIONS
    // ============================================================

    var _bulkStudents = [];

    window.generateBulkChallanPdf = function (students, mode) {
        if (typeof window.jspdf === 'undefined') {
            showToast('PDF library not loaded. Please refresh.', 'error');
            return;
        }

        var loaded = { logo: null, stamp: null };
        var pending = 2;
        var fallbackTimer = setTimeout(function () { buildBulkPdf(loaded.logo, loaded.stamp); }, 4000);

        function tryLoad() {
            if (--pending <= 0) { clearTimeout(fallbackTimer); buildBulkPdf(loaded.logo, loaded.stamp); }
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

        function buildBulkPdf(logo, stamp) {
            try {
                var includeAdmission = document.getElementById('bulkIncludeAdmission') ?
                    document.getElementById('bulkIncludeAdmission').checked : true;

                const { jsPDF } = window.jspdf;
                const doc = new jsPDF({ unit: 'mm', format: 'a4' });

                var pageW = 210;
                var margin = 15;
                var contentW = pageW - margin * 2;
                var black = [0, 0, 0];
                var headerBg = [229, 229, 229];
                var sectionColor = [102, 102, 102];
                var rowBg = [245, 245, 245];
                var tblHeaderBg = [211, 211, 211];
                var grayColor = [107, 114, 128];

                students.forEach(function (student, idx) {
                    if (idx > 0) doc.addPage();

                    var monthlyFee = parseFloat(student.base_fee || 0);
                    var admFee = (includeAdmission && !student.last_paid_month) ? (parseFloat(student.admission_fee || 0) - parseFloat(student.admission_waiver || 0)) : 0;
                    if (admFee < 0) admFee = 0;
                    var unpaidMonths = student.unpaid_months || [];
                    var months = unpaidMonths.map(function (m) { return { value: m, label: m }; });
                    var totalAmount = (months.length * monthlyFee) + admFee;

                    var prefix = student.student_type === 'library' ? 'Lib' : (student.student_type === 'degree' ? 'Deg' : 'Crs');
                    var challanNo = 'EDU/Challan/' + prefix + String(student.source_id).padStart(3, '0');

                    // === Audit header ===
                    doc.setFontSize(7);
                    doc.setTextColor(...grayColor);
                    doc.setFont(undefined, 'normal');
                    var auditInfo = 'Generated By: ' + (admin.full_name || admin.username || 'Administrator') + ' | Designation: ' + (admin.role || 'N/A') + ' | ' + new Date().toLocaleString();
                    doc.text(auditInfo, margin, margin - 2);

                    // === HEADER ===
                    var y = margin + 2;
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
                    doc.text('Due: 10th each month', pageW - margin - 2, y + 17, { align: 'right' });

                    var copyLabel = 'STUDENT COPY';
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

                    months.forEach(function (m, mi) {
                        var num = admFee > 0 ? mi + 2 : mi + 1;
                        doc.text(String(num), c1, y);
                        doc.text(m.label, c2, y);
                        doc.text('Rs ' + monthlyFee.toFixed(2), c3, y);
                        doc.setFont(undefined, 'bold');
                        doc.text('UNPAID', c4, y);
                        doc.setFont(undefined, 'normal');
                        y += 5.5;
                    });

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

                    var words = numberToWords(totalAmount);
                    doc.setFontSize(5.5);
                    doc.setFont(undefined, 'normal');
                    doc.setTextColor(...sectionColor);
                    doc.text('(in words): Rupees ' + words + ' only', margin + 2, y);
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

                    if (stamp) {
                        doc.saveGraphicsState();
                        doc.setGState(new doc.GState({ opacity: 0.35 }));
                        try { doc.addImage(stamp, 'PNG', pageW - margin - 20, y - 8, 20, 20); } catch (_) {}
                        doc.restoreGraphicsState();
                    }

                    // === Footer ===
                    doc.setFontSize(6);
                    doc.setTextColor(...grayColor);
                    doc.setFont(undefined, 'normal');
                    doc.text('HRM & Admin Management System — Bulk Fee Challan | Student #' + (idx + 1) + ' of ' + students.length, margin, 286);
                    doc.text('Officially generated by the HRM Admin System, developed by EduTech Solutions. (IT Team)', margin, 290);
                    doc.text('For verification and support, visit www.edutechsolutionpk.com or email info@edutechsolutionpk.com', margin, 294);
                });

                if (mode === 'print') {
                    doc.autoPrint();
                    var blob = doc.output('blob');
                    var url2 = URL.createObjectURL(blob);
                    var win = window.open(url2);
                    if (!win) {
                        var link = document.createElement('a');
                        link.href = url2;
                        link.target = '_blank';
                        link.click();
                    }
                    setTimeout(function () { URL.revokeObjectURL(url2); }, 60000);
                } else {
                    doc.save('Bulk_Challans_' + new Date().toISOString().slice(0, 10) + '.pdf');
                }
                showToast('Generated ' + students.length + ' challan(s) successfully!');
            } catch (e) {
                showToast('Bulk challan error: ' + e.message, 'error');
            }
        }
    };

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

    loadData();
})();
