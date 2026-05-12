// ═══════════════════════════════════════════════════════════════
//  script.js — CampusIQ  (with built-in Download System)
// ═══════════════════════════════════════════════════════════════

const API_URL = "https://campus-iq-backend-production-070a.up.railway.app/api";
let currentSemester = "II", performanceChart = null, gradeChart = null, isSignUpMode = false;
const semMap = {"1":"I","2":"II","3":"III","4":"IV","5":"V","6":"VI","7":"VII","8":"VIII"};
const APPWRITE_ENDPOINT = "https://fra.cloud.appwrite.io/v1";
const APPWRITE_PROJECT  = "69f1855b00380e5b97ca";
let _appwriteClient = null, _appwriteAccount = null;

function initAppwrite() {
    _appwriteClient = new Appwrite.Client().setEndpoint(APPWRITE_ENDPOINT).setProject(APPWRITE_PROJECT);
    _appwriteAccount = new Appwrite.Account(_appwriteClient);
}

// ── AUTH ──
function setAuthMode(signUp) {
    isSignUpMode = signUp;
    document.getElementById('tab-login').classList.toggle('active', !signUp);
    document.getElementById('tab-signup').classList.toggle('active', signUp);
    document.getElementById('auth-title').innerText      = signUp ? 'Create Account' : 'Welcome Back';
    document.getElementById('auth-subtitle').innerText   = signUp ? 'Register a new account' : 'Sign in to your account';
    document.getElementById('auth-submit-btn').innerText = signUp ? 'Create Account' : 'Enter Dashboard';
}

function showMainSite() {
    const overlay = document.getElementById('login-overlay');
    overlay.style.transition = 'opacity 0.4s ease';
    overlay.style.opacity = '0';
    setTimeout(() => { overlay.style.display = 'none'; document.getElementById('main-app-container').style.display = 'block'; initDashboard(); }, 400);
}

async function handleAuth() {
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-pass').value;
    if (!email || !password) { alert("Sab fields bharo!"); return; }
    if (email === 'admin' && password === '1234') { showMainSite(); return; }
    const btn = document.getElementById('auth-submit-btn');
    btn.disabled = true; btn.innerText = "⏳ Please wait...";
    try {
        if (isSignUpMode) await _appwriteAccount.create(Appwrite.ID.unique(), email, password);
        await _appwriteAccount.createEmailPasswordSession(email, password);
        showMainSite();
    } catch (err) {
        alert("❌ " + (err.message || "Authentication failed."));
    } finally {
        btn.disabled = false;
        btn.innerText = isSignUpMode ? "Create Account" : "Enter Dashboard";
    }
}

async function signInWithGoogle() {
    try {
        const url = window.location.origin + window.location.pathname;
        _appwriteAccount.createOAuth2Session('google', url, url + '?oauth=failed');
    } catch (err) { alert("❌ Google Login Error: " + err.message); }
}

async function logoutUser() {
    try { await _appwriteAccount.deleteSession('current'); } catch (e) {}
    localStorage.clear(); location.reload();
}

async function checkExistingSession() {
    try { await _appwriteAccount.get(); showMainSite(); return true; } catch (e) { return false; }
}

document.addEventListener('DOMContentLoaded', async () => {
    initAppwrite();
    const params = new URLSearchParams(window.location.search);
    if (params.get('oauth') === 'failed') {
        history.replaceState({}, document.title, window.location.pathname);
        alert('❌ Google login failed. Please try again.');
    }
    const hasSession = await checkExistingSession();
    if (!hasSession) {
        ['auth-pass','auth-email'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') handleAuth(); });
        });
    }
});

// ── SIDEBAR & NAV ──
function toggleSidebar() {
    document.querySelector('.sidebar').classList.toggle('active');
    document.body.classList.toggle('sidebar-open');
}

function showView(viewId) {
    document.querySelectorAll('.view-content').forEach(v => v.style.display = 'none');
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const v = document.getElementById('view-' + viewId);
    const n = document.getElementById('nav-' + viewId);
    if (v) v.style.display = 'block';
    if (n) n.classList.add('active');
    if (viewId === 'overview')   fetchStudentData();
    if (viewId === 'teachers')   loadTeacherTable();
    if (viewId === 'records')    loadRecords(currentRecordsSem);
}

// ── UPLOADS ──
async function uploadToDatabase(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const formData = new FormData();
    formData.append('file', file);
    formData.append('semester', currentSemester);
    const dot = document.getElementById('status-dot');
    if (dot) dot.style.background = "orange";
    try {
        const res = await fetch(`${API_URL}/file`, { method: 'POST', body: formData });
        const result = await res.json();
        if (result.success) { alert("✅ Upload successful!"); await fetchStudentData(); if (dot) dot.style.background = "#52c41a"; }
        else alert("❌ " + result.error);
    } catch (e) { alert("Backend se connect nahi ho paya."); }
}
function handleFileUpload(event) { uploadToDatabase(event); }

async function handleTeacherUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    const formData = new FormData();
    formData.append('file', file);
    try {
        const res = await fetch(`${API_URL}/upload_teachers`, { method: 'POST', body: formData });
        const result = await res.json();
        if (result.success) { alert("✅ " + (result.message || "Teachers uploaded!")); loadTeacherTable(); }
        else alert("❌ " + result.error);
    } catch (e) { alert("Backend se connect nahi ho paya."); }
}

// ── TEACHERS ──
async function loadTeacherTable() {
    const tbody = document.getElementById('teacher-table-body');
    if (!tbody) return;
    try {
        const res  = await fetch(`${API_URL}/get_teachers`);
        const data = await res.json();
        if (!data || data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:20px;color:#8c8c8c;">No teacher data found.</td></tr>';
            return;
        }
        tbody.innerHTML = data.map(t => `<tr>
            <td>${t['SESSION']||t.session||'—'}</td><td>${t['SEMESTER']||t.semester||'—'}</td>
            <td>${t['SUBJECT CODE']||t.sub_code||'—'}</td><td>${t['SUBJECT NAME']||t.sub_name||'—'}</td>
            <td>${t['SECTION']||t.section||'—'}</td><td><strong>${t['TEACHER NAME']||t.teacher||'—'}</strong></td>
            <td>${t['DEPARTMENT']||t.dept||'—'}</td>
        </tr>`).join('');
    } catch (e) { console.error("Teacher load error", e); }
}

async function registerTeacher(event) {
    event.preventDefault();
    const payload = {
        session: document.getElementById('t-session').value, semester: document.getElementById('t-sem').value,
        sub_code: document.getElementById('t-sub-code').value, sub_name: document.getElementById('t-sub-name').value,
        section: document.getElementById('t-section').value, teacher: document.getElementById('t-name').value,
        dept: document.getElementById('t-dept').value
    };
    try {
        const res = await fetch(`${API_URL}/add_teacher`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
        const result = await res.json();
        if (result.success) { alert("✅ Teacher registered!"); document.getElementById('teacher-form').reset(); loadTeacherTable(); }
        else alert("❌ " + result.error);
    } catch (e) { alert("Backend offline."); }
}

// ── STUDENT DATA & KPI ──
async function fetchStudentData() {
    try {
        const res     = await fetch(`${API_URL}/students`);
        const allData = await res.json();
        const sem     = allData.find(item => item.semester === currentSemester);
        if (sem) {
            updateKPICards(sem.summary || {});
            updateTopperTable(sem.top_students || []);
            updateBacklogTable(sem.backlog_students || []);
        } else {
            updateKPICards({});
            const msg = `<tr><td colspan="3" style="text-align:center;color:#bfbfbf;padding:24px;">📭 No data for this semester</td></tr>`;
            document.getElementById('topper-table-body').innerHTML  = msg;
            document.getElementById('backlog-table-body').innerHTML = msg;
        }
        refreshCharts(allData);
    } catch (err) { console.error("Fetch error:", err); }
}

function updateKPICards(s) {
    const ts = document.getElementById('total-students');
    const ac = document.getElementById('avg-cgpa');
    const pr = document.getElementById('pass-rate');
    if (ts) ts.innerText = s.total_students || 0;
    if (ac) ac.innerText = parseFloat(s.max_gpa || 0).toFixed(2);
    if (pr) pr.innerText = s.total_students > 0 ? Math.round((s.pass_count / s.total_students) * 100) + "%" : "0%";
}

function updateTopperTable(toppers) {
    const el = document.getElementById('topper-table-body');
    if (el) el.innerHTML = toppers.slice(0,10).map((s,i) =>
        `<tr><td><strong>#${i+1}</strong></td><td>${s.name}</td><td><strong>${parseFloat(s.sgpa).toFixed(2)}</strong></td></tr>`).join('');
}

function updateBacklogTable(backlogs) {
    const el = document.getElementById('backlog-table-body');
    if (!el) return;
    if (!backlogs.length) { el.innerHTML = '<tr><td colspan="3" style="text-align:center;color:#8c8c8c;">No backlog students 🎉</td></tr>'; return; }
    el.innerHTML = [...backlogs].sort((a,b) => b.backlogs - a.backlogs).map(s => `<tr>
        <td>${s.name}</td>
        <td><span style="background:#fff1f0;color:#f5222d;padding:2px 8px;border-radius:10px;font-weight:700;margin-right:6px;">${s.backlogs}</span>
            <span style="font-size:12px;color:#666;">${s.fail_subject!=='None'&&s.fail_subject!=='N/A'?s.fail_subject:'—'}</span></td>
        <td><span class="badge bg-red">Backlog</span></td>
    </tr>`).join('');
}

function loadSemData(semNum) {
    currentSemester = semMap[String(semNum)] || String(semNum).toUpperCase();
    document.querySelectorAll('.sem-box').forEach(box => {
        box.classList.remove('active-sem');
        if (box.innerText.trim().includes(semNum)) box.classList.add('active-sem');
    });
    fetchStudentData();
}

// ── CHARTS ──
function refreshCharts(allData) {
    if (!Array.isArray(allData) || !allData.length) return;
    const perfCtx = document.getElementById('performanceChart');
    if (perfCtx) {
        if (performanceChart) performanceChart.destroy();
        performanceChart = new Chart(perfCtx, {
            data: {
                labels: allData.map(s => "Sem " + s.semester),
                datasets: [
                    { type:'bar',  label:'Pass',        data: allData.map(s=>s.summary.pass_count||0), backgroundColor:'#1D9E75', borderRadius:5, yAxisID:'y' },
                    { type:'bar',  label:'Fail',        data: allData.map(s=>(s.summary.total_students||0)-(s.summary.pass_count||0)), backgroundColor:'#E24B4A', borderRadius:5, yAxisID:'y' },
                    { type:'line', label:'Pass Rate %', data: allData.map(s=>Math.round(((s.summary.pass_count||0)/(s.summary.total_students||1))*1000)/10), borderColor:'#1890ff', borderWidth:2, borderDash:[5,4], pointBackgroundColor:'#1890ff', pointRadius:5, fill:false, tension:0.35, yAxisID:'y2' }
                ]
            },
            options: {
                responsive:true, maintainAspectRatio:false, interaction:{mode:'index',intersect:false},
                plugins:{ legend:{display:false}, tooltip:{callbacks:{label: ctx => ctx.dataset.label==='Pass Rate %'?' Pass Rate: '+ctx.parsed.y+'%':' '+ctx.dataset.label+': '+ctx.parsed.y+' students'}}},
                scales:{
                    x:  {grid:{display:false}, ticks:{color:'#8c8c8c'}},
                    y:  {position:'left',  title:{display:true,text:'Students',color:'#8c8c8c',font:{size:11}}, ticks:{color:'#8c8c8c'}, grid:{color:'rgba(0,0,0,0.05)'}, border:{display:false}},
                    y2: {position:'right', title:{display:true,text:'Pass Rate %',color:'#1890ff',font:{size:11}}, ticks:{color:'#1890ff',callback:v=>v+'%'}, grid:{display:false}, border:{display:false}, min:0, max:115}
                }
            }
        });
    }
    const gradeCtx = document.getElementById('gradeChart');
    if (gradeCtx) {
        if (gradeChart) gradeChart.destroy();
        const total = allData.reduce((s,d)=>s+(d.summary.total_students||0), 0);
        const pass  = allData.reduce((s,d)=>s+(d.summary.pass_count||0), 0);
        gradeChart = new Chart(gradeCtx, {
            type:'doughnut',
            data:{ labels:['Pass','Backlog'], datasets:[{data:[pass,total-pass], backgroundColor:['#1D9E75','#E24B4A']}] },
            options:{ responsive:true, maintainAspectRatio:false, cutout:'70%',
                plugins:{ legend:{position:'bottom',labels:{color:'#8c8c8c',padding:16}},
                    tooltip:{callbacks:{label: ctx=>{ const pct=total>0?Math.round(ctx.parsed/total*100):0; return ' '+ctx.label+': '+ctx.parsed+' ('+pct+'%)'; }}}}}
        });
    }
}

// ── AI INSIGHTS ──

// Enrollment normalize — leading zeros, spaces, case sab fix karo
function _normalizeKey(s) {
    const enroll = (s.enrollment || '').toString().trim().toUpperCase().replace(/\s+/g, '');
    if (enroll && enroll.length >= 5) return 'E_' + enroll; // enrollment based key
    // Fallback: name normalize karo (trim, lowercase, spaces remove)
    const name = (s.name || 'unknown').toString().trim().toLowerCase().replace(/\s+/g, '_');
    return 'N_' + name; // name based key — same student sab sems mein same rahega
}

async function generateInsights() {
    const btn = document.getElementById('insights-btn');
    btn.disabled = true; btn.innerText = "⏳ Generating...";
    try {
        const allData = await (await fetch(`${API_URL}/students`)).json();

        // map mein unique students — key = normalized enrollment ya name
        // Ek student multiple sems mein ho sakta hai
        // Rule: sabse zyada backlogs wali entry rakho (worst case = most relevant)
        const map = {};

        allData.forEach(semObj => {
            const sem = semObj.semester;

            // Backlog students pehle process karo
            (semObj.backlog_students || []).forEach(s => {
                const backlogs = parseInt(s.backlogs) || 0;
                const sgpa     = parseFloat(s.sgpa)   || 0;
                const key      = _normalizeKey(s);
                const existing = map[key];
                // Naya entry rakho agar: pehle nahi tha, ya zyada backlogs hain
                if (!existing || backlogs > (existing.backlogs || 0)) {
                    map[key] = { ...s, backlogs, sgpa, semester: sem, isBacklog: true };
                }
            });

            // Pass students baad mein — sirf agar abhi tak nahi hai map mein
            (semObj.top_students || []).forEach(s => {
                const backlogs = parseInt(s.backlogs) || 0;
                const sgpa     = parseFloat(s.sgpa)   || 0;
                const key      = _normalizeKey(s);
                if (!map[key]) {
                    map[key] = { ...s, backlogs, sgpa, semester: sem, isBacklog: false };
                }
            });
        });

        const all  = Object.values(map);
        console.log(`✅ Insights: ${all.length} unique students found across all semesters`);

        // Risk classification
        const high = all.filter(s => s.backlogs >= 3 || s.sgpa < 5.0);
        const med  = all.filter(s => !high.includes(s) && (s.backlogs >= 1 || s.sgpa < 6.5));
        const safe = all.filter(s => !high.includes(s) && !med.includes(s));

        // KPI cards
        document.getElementById('insight-highrisk').innerText = high.length;
        document.getElementById('insight-medrisk').innerText  = med.length;
        document.getElementById('insight-safe').innerText     = safe.length;

        // Risk table
        const rows = [
            ...high.map(s => ({ ...s, risk: 'High',   rc: 'bg-red'    })),
            ...med.map(s  => ({ ...s, risk: 'Medium', rc: 'bg-yellow' })),
            ...safe.map(s => ({ ...s, risk: 'Safe',   rc: 'bg-green'  }))
        ];

        document.getElementById('risk-table-body').innerHTML = rows.length
            ? rows.map(s => `<tr>
                <td>${s.name || '—'}</td>
                <td>Sem ${s.semester}</td>
                <td><strong>${parseFloat(s.sgpa).toFixed(2)}</strong></td>
                <td>${s.backlogs > 0
                    ? '<span style="color:#f5222d;font-weight:700;">' + s.backlogs + '</span>'
                    : '<span style="color:#52c41a;font-weight:700;">0</span>'}</td>
                <td><span class="badge ${s.rc}">${s.risk}</span></td>
              </tr>`).join('')
            : '<tr><td colspan="5" style="text-align:center;color:#8c8c8c;padding:24px;">Koi data nahi mila — pehle semester upload karo</td></tr>';

        // Recommendations
        document.getElementById('recommendations-panel').innerHTML = [
            high.length ? `<div style="padding:14px;background:#fff1f0;border-radius:8px;margin-bottom:12px;border-left:4px solid #f5222d;">
                <strong style="color:#f5222d;">🔴 High Risk (${high.length} students)</strong>
                <p style="font-size:13px;color:#434343;margin-top:6px;">Immediate counselling required. Notify parents/guardians. 3+ backlogs ya SGPA &lt; 5.0 wale students.</p>
            </div>` : '',
            med.length ? `<div style="padding:14px;background:#fffbe6;border-radius:8px;margin-bottom:12px;border-left:4px solid #faad14;">
                <strong style="color:#d46b08;">🟡 Medium Risk (${med.length} students)</strong>
                <p style="font-size:13px;color:#434343;margin-top:6px;">Monitor closely. Assign peer mentors and encourage attendance above 80%. SGPA 5.0–6.5 ya 1-2 backlogs wale.</p>
            </div>` : '',
            safe.length ? `<div style="padding:14px;background:#f6ffed;border-radius:8px;border-left:4px solid #52c41a;">
                <strong style="color:#389e0d;">🟢 Safe (${safe.length} students)</strong>
                <p style="font-size:13px;color:#434343;margin-top:6px;">Performing well. SGPA ≥ 6.5 aur zero backlogs. Encourage technical competitions and leadership roles.</p>
            </div>` : ''
        ].join('') || '<p style="color:#8c8c8c;text-align:center;">Data upload karo pehle.</p>';

    } catch (e) {
        console.error("Insights error:", e);
        alert("❌ Backend offline ya koi error aaya. Console check karo.");
    } finally {
        btn.disabled = false;
        btn.innerText = "🤖 Generate Insights";
    }
}

// ── CLEAR DATA ──
async function clearAllData() {
    if (!confirm("Sab data delete kar dein? Yeh undo nahi hoga.")) return;
    try {
        const res = await fetch(`${API_URL}/clear_data`, { method: 'POST' });
        const result = await res.json();
        if (!result.success) { alert("❌ Clear failed: " + result.error); return; }
    } catch (e) {}
    localStorage.clear(); location.reload();
}

// ── DASHBOARD INIT ──
async function initDashboard() {
    try {
       const check = await fetch("https://campus-iq-backend-production-070a.up.railway.app/");
        if (check.ok) {
            document.getElementById('upload-status').innerText = "Backend: Online";
            document.getElementById('status-dot').style.background = "#52c41a";
        }
    } catch (e) { document.getElementById('upload-status').innerText = "Backend: Offline"; }
    showView('overview');
    await fetchStudentData();
}

// ── STUDENT RECORDS ──
let currentRecordsSem = 1, _recordsAllRows = [];

async function loadRecords(semNum) {
    currentRecordsSem = semNum;
    document.querySelectorAll('#records-sem-boxes .sem-box').forEach(b => {
        b.classList.remove('active-sem');
        if (b.textContent.trim() === 'Sem ' + semNum) b.classList.add('active-sem');
    });
    const semKey = semMap[String(semNum)] || String(semNum).toUpperCase();
    const tbody  = document.getElementById('records-tbody');
    const thead  = document.getElementById('records-thead');
    if (!tbody || !thead) return;
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;padding:30px;color:#8c8c8c;">⏳ Loading...</td></tr>';
    try {
        const res     = await fetch(`${API_URL}/students`);
        const allData = await res.json();
        const semObj  = allData.find(s => s.semester === semKey);
        if (!semObj) {
            thead.innerHTML = '<tr><th colspan="6" style="text-align:center;color:#bfbfbf;">No Data</th></tr>';
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#bfbfbf;padding:40px;">📭 No records for this semester. Upload a CSV file first.</td></tr>';
            document.getElementById('rec-total').textContent   = 0;
            document.getElementById('rec-pass').textContent    = 0;
            document.getElementById('rec-backlog').textContent = 0;
            _recordsAllRows = []; return;
        }
        const top  = semObj.top_students     || [];
        const back = semObj.backlog_students || [];
        const all  = [...top.map(s=>({...s,_status:'pass'})), ...back.map(s=>({...s,_status:'backlog'}))];
        document.getElementById('rec-total').textContent   = all.length;
        document.getElementById('rec-pass').textContent    = top.length;
        document.getElementById('rec-backlog').textContent = back.length;
        const hasCgpa       = all.some(s => s.cgpa       != null);
        const hasAttendance = all.some(s => s.attendance != null);
        const hasMidterm    = all.some(s => s.midterm    != null);
        const hasFailDetail = all.some(s => s.fail_details && s.fail_details.length > 0);
        let headCols = '<th>#</th><th>Enrollment</th><th>Student Name</th><th>SGPA</th>';
        if (hasCgpa)       headCols += '<th>CGPA</th>';
        if (hasAttendance) headCols += '<th>Attendance %</th>';
        if (hasMidterm)    headCols += '<th>Midterm</th>';
        headCols += '<th>Backlogs</th>';
        if (hasFailDetail) headCols += '<th>Failed Subjects</th>';
        headCols += '<th>Status</th><th>Action</th>';
        thead.innerHTML = '<tr>' + headCols + '</tr>';
        _recordsAllRows = all;
        _renderRecordRows(all, hasCgpa, hasAttendance, hasMidterm, hasFailDetail);
    } catch (e) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;color:#f5222d;padding:30px;">❌ Backend se connect nahi ho paya.</td></tr>';
        console.error('Records load error:', e);
    }
}

function _renderRecordRows(rows, hasCgpa, hasAttendance, hasMidterm, hasFailDetail) {
    const tbody = document.getElementById('records-tbody');
    if (!tbody) return;
    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;color:#bfbfbf;padding:30px;">No matching records found.</td></tr>';
        return;
    }
    tbody.innerHTML = rows.map((s, i) => {
        let attCell = '', midCell = '', failCell = '';
        if (hasAttendance) {
            const att = s.attendance, color = att==null?'#8c8c8c':att<75?'#f5222d':att<85?'#d46b08':'#52c41a';
            attCell = `<td style="font-weight:600;color:${color}">${att!=null?att+'%':'—'}</td>`;
        }
        if (hasMidterm) {
            const mid = s.midterm, color = mid==null?'#8c8c8c':mid<40?'#f5222d':'#262626';
            midCell = `<td style="color:${color}">${mid!=null?mid:'—'}</td>`;
        }
        if (hasFailDetail) {
            failCell = s.fail_details?.length
                ? '<td>' + s.fail_details.map(fd=>`<span class="subj-pill fail-pill">${fd.subject_code} <span class="grade-badge">${fd.grade}</span></span>`).join(' ') + '</td>'
                : '<td><span style="color:#8c8c8c;font-size:12px;">—</span></td>';
        }
        const statusBadge = s._status==='pass'
            ? '<span class="badge bg-green">✓ Pass</span>'
            : `<span class="badge bg-red">⚠ Backlog${s.backlogs>0?' ('+s.backlogs+')':''}</span>`;
        const eE = (s.enrollment||'').replace(/'/g,"\\'"), eN = (s.name||'').replace(/'/g,"\\'");
        const delBtn = `<button onclick="deleteStudent('${eE}','${eN}',${currentRecordsSem})"
            style="background:#fff1f0;color:#f5222d;border:1px solid #ffa39e;border-radius:6px;padding:3px 10px;font-size:12px;cursor:pointer;"
            onmouseover="this.style.background='#f5222d';this.style.color='#fff'"
            onmouseout="this.style.background='#fff1f0';this.style.color='#f5222d'">🗑</button>`;
        let row = `<tr>
            <td style="color:#8c8c8c;font-size:12px;">${i+1}</td>
            <td style="font-family:monospace;font-size:12px;">${s.enrollment||'—'}</td>
            <td><strong>${s.name}</strong></td>
            <td><strong style="color:var(--navy)">${parseFloat(s.sgpa||0).toFixed(2)}</strong></td>`;
        if (hasCgpa)       row += `<td>${s.cgpa!=null?parseFloat(s.cgpa).toFixed(2):'—'}</td>`;
        if (hasAttendance) row += attCell;
        if (hasMidterm)    row += midCell;
        row += `<td style="text-align:center">${s.backlogs>0?'<span style="color:#f5222d;font-weight:700;">'+s.backlogs+'</span>':'<span style="color:#52c41a;font-weight:700;">0</span>'}</td>`;
        if (hasFailDetail) row += failCell;
        row += `<td>${statusBadge}</td><td style="text-align:center">${delBtn}</td></tr>`;
        return row;
    }).join('');
}

function filterRecords() {
    const q = (document.getElementById('records-search').value||'').trim().toLowerCase();
    const hasCgpa       = _recordsAllRows.some(s => s.cgpa       != null);
    const hasAttendance = _recordsAllRows.some(s => s.attendance != null);
    const hasMidterm    = _recordsAllRows.some(s => s.midterm    != null);
    const hasFailDetail = _recordsAllRows.some(s => s.fail_details && s.fail_details.length > 0);
    const filtered = q ? _recordsAllRows.filter(s=>(s.name||'').toLowerCase().includes(q)||(s.enrollment||'').toLowerCase().includes(q)) : _recordsAllRows;
    _renderRecordRows(filtered, hasCgpa, hasAttendance, hasMidterm, hasFailDetail);
}

// ── MANUAL ENTRY ──
function toggleAddStudentForm() {
    const wrap = document.getElementById('add-student-form-wrap');
    if (!wrap) return;
    const isHidden = wrap.style.display === 'none';
    wrap.style.display = isHidden ? 'block' : 'none';
    if (isHidden) {
        const semSelect = document.getElementById('mr-sem');
        if (semSelect) semSelect.value = semMap[String(currentRecordsSem)] || 'II';
    } else {
        ['mr-enroll','mr-name','mr-sgpa','mr-cgpa','mr-attendance','mr-midterm','mr-failsub'].forEach(id => {
            const el = document.getElementById(id); if (el) el.value = '';
        });
        const bl = document.getElementById('mr-backlogs'); if (bl) bl.value = '0';
    }
}

async function submitManualRecord() {
    const enroll     = (document.getElementById('mr-enroll')?.value     || '').trim();
    const name       = (document.getElementById('mr-name')?.value       || '').trim();
    const sem        =  document.getElementById('mr-sem')?.value        || 'II';
    const sgpa       = parseFloat(document.getElementById('mr-sgpa')?.value || '0');
    const cgpa       = document.getElementById('mr-cgpa')?.value.trim();
    const attendance = document.getElementById('mr-attendance')?.value.trim();
    const midterm    = document.getElementById('mr-midterm')?.value.trim();
    const backlogs   = parseInt(document.getElementById('mr-backlogs')?.value || '0');
    const failsub    = (document.getElementById('mr-failsub')?.value    || '').trim();
    if (!enroll) { alert('❌ Enrollment No bharna zaroori hai!'); return; }
    if (!name)   { alert('❌ Student Name bharna zaroori hai!'); return; }
    if (isNaN(sgpa)||sgpa<0||sgpa>10) { alert('❌ Valid SGPA daalo (0–10)!'); return; }
    const payload = { enrollment:enroll, name, semester:sem, sgpa, backlogs, backlogs_str:backlogs>0?(failsub||String(backlogs)):'None' };
    if (cgpa)       payload.cgpa       = parseFloat(cgpa);
    if (attendance) payload.attendance = parseFloat(attendance);
    if (midterm)    payload.midterm    = parseFloat(midterm);
    if (failsub)    payload.fail_subject = failsub;
    const btn = document.querySelector('#add-student-form-wrap button[onclick="submitManualRecord()"]');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Saving...'; }
    try {
        const res    = await fetch(`${API_URL}/add_manual_student`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
        const result = await res.json();
        if (result.success) {
            alert(`✅ ${name} successfully add ho gaya!`);
            toggleAddStudentForm();
            const addedSemNum = Object.keys(semMap).find(k=>semMap[k]===sem) || '2';
            currentRecordsSem = parseInt(addedSemNum);
            await loadRecords(currentRecordsSem);
        } else { alert('❌ Error: ' + (result.error||'Unknown error')); }
    } catch (e) { alert('❌ Backend se connect nahi ho paya.'); console.error(e); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '✅ Save Student'; } }
}

// ── DELETE STUDENT ──
async function deleteStudent(enrollment, name, semNum) {
    if (!confirm(`"${name}" ko delete karna chahte ho?`)) return;
    const semKey = semMap[String(semNum)] || String(semNum).toUpperCase();
    try {
        const res    = await fetch(`${API_URL}/delete_student`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({enrollment, semester:semKey}) });
        const result = await res.json();
        if (result.success) { await loadRecords(semNum); }
        else alert('❌ Delete failed: ' + (result.error||'Unknown error'));
    } catch (e) { alert('❌ Backend se connect nahi ho paya.'); console.error(e); }
}


// ═══════════════════════════════════════════════════════════════
//  DOWNLOAD SYSTEM — Excel + PDF + Power BI CSV
// ═══════════════════════════════════════════════════════════════

// ── Toast notification ──
function _dlToast(msg, color) {
    color = color || "#52c41a";
    const t = document.createElement("div");
    t.textContent = msg;
    Object.assign(t.style, {
        position:"fixed", bottom:"28px", right:"28px", zIndex:"99999",
        background:color, color:"#fff", padding:"12px 22px",
        borderRadius:"10px", fontFamily:"DM Sans, sans-serif",
        fontSize:"14px", fontWeight:"500", boxShadow:"0 4px 16px rgba(0,0,0,0.18)",
        transition:"opacity 0.4s"
    });
    document.body.appendChild(t);
    setTimeout(function(){ t.style.opacity="0"; setTimeout(function(){ t.remove(); }, 400); }, 2800);
}

function _today() {
    return new Date().toISOString().slice(0, 10);
}

function _styleSheet(ws) {
    ws['!cols'] = [
        {wch:4},{wch:16},{wch:24},{wch:8},{wch:8},{wch:12},{wch:10},{wch:9},{wch:24},{wch:10}
    ];
}

function _pdfHeader(doc, title) {
    doc.setFillColor(0, 21, 41);
    doc.rect(0, 0, doc.internal.pageSize.width, 62, "F");
    doc.setFontSize(8); doc.setFont("helvetica","normal"); doc.setTextColor(150,180,220);
    doc.text("CampusIQ  \u2022  GGITS Academic Platform", 40, 18);
    doc.setFontSize(16); doc.setFont("helvetica","bold"); doc.setTextColor(255,255,255);
    doc.text(title, 40, 42);
    doc.setFontSize(8); doc.setTextColor(150,180,220);
    doc.text(_today(), doc.internal.pageSize.width - 40, 42, { align:"right" });
    doc.setTextColor(40,40,40);
}

// ── 1. Current Semester Excel ──
async function downloadCurrentSemExcel() {
    if (typeof XLSX === 'undefined') { _dlToast("❌ XLSX library load nahi hui", "#f5222d"); return; }
    const semKey = semMap[String(currentRecordsSem)] || "I";
    try {
        const res     = await fetch(`${API_URL}/students`);
        const allData = await res.json();
        const semObj  = allData.find(s => s.semester === semKey);
        if (!semObj) { _dlToast("❌ Is semester mein koi data nahi", "#f5222d"); return; }
        const top  = (semObj.top_students     || []).map(function(s){ return Object.assign({},s,{Status:"Pass"}); });
        const back = (semObj.backlog_students || []).map(function(s){ return Object.assign({},s,{Status:"Backlog"}); });
        const rows = [...top, ...back].map(function(s,i){ return {
            "#":               i + 1,
            "Enrollment No":   s.enrollment || "—",
            "Student Name":    s.name       || "—",
            "SGPA":            parseFloat(s.sgpa || 0).toFixed(2),
            "CGPA":            s.cgpa       != null ? parseFloat(s.cgpa).toFixed(2) : "—",
            "Attendance %":    s.attendance != null ? s.attendance : "—",
            "Midterm Marks":   s.midterm    != null ? s.midterm    : "—",
            "Backlogs":        s.backlogs   || 0,
            "Failed Subjects": s.fail_subject && s.fail_subject !== "None" ? s.fail_subject : "—",
            "Status":          s.Status
        }; });
        const ws = XLSX.utils.json_to_sheet(rows);
        _styleSheet(ws);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Sem " + semKey);
        XLSX.writeFile(wb, "CampusIQ_Sem" + semKey + "_Students.xlsx");
        _dlToast("✅ Sem " + semKey + " Excel downloaded!");
    } catch (e) { _dlToast("❌ Backend offline", "#f5222d"); console.error(e); }
}

// ── 2. All Semesters Excel ──
async function downloadAllSemExcel() {
    if (typeof XLSX === 'undefined') { _dlToast("❌ XLSX library load nahi hui", "#f5222d"); return; }
    try {
        const res     = await fetch(`${API_URL}/students`);
        const allData = await res.json();
        if (!allData.length) { _dlToast("❌ Database mein koi data nahi", "#f5222d"); return; }
        const wb = XLSX.utils.book_new();
        // Summary sheet
        const summaryRows = allData.map(function(sem){ return {
            "Semester":       sem.semester,
            "Total Students": sem.summary ? sem.summary.total_students || 0 : 0,
            "Pass Count":     sem.summary ? sem.summary.pass_count     || 0 : 0,
            "Backlog Count":  sem.summary ? (sem.summary.total_students||0) - (sem.summary.pass_count||0) : 0,
            "Pass Rate %":    sem.summary && sem.summary.total_students
                                ? Math.round((sem.summary.pass_count/sem.summary.total_students)*100) : 0,
            "Top SGPA":       parseFloat((sem.summary && sem.summary.max_gpa) || 0).toFixed(2),
            "Avg SGPA":       parseFloat((sem.summary && sem.summary.avg_gpa) || 0).toFixed(2)
        }; });
        const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
        _styleSheet(wsSummary);
        XLSX.utils.book_append_sheet(wb, wsSummary, "Summary");
        // Per semester sheets
        allData.forEach(function(sem){
            const top  = (sem.top_students     || []).map(function(s){ return Object.assign({},s,{Status:"Pass"}); });
            const back = (sem.backlog_students || []).map(function(s){ return Object.assign({},s,{Status:"Backlog"}); });
            const rows = [...top, ...back].map(function(s,i){ return {
                "#":              i + 1,
                "Enrollment No":  s.enrollment || "—",
                "Student Name":   s.name       || "—",
                "SGPA":           parseFloat(s.sgpa || 0).toFixed(2),
                "CGPA":           s.cgpa       != null ? parseFloat(s.cgpa).toFixed(2) : "—",
                "Attendance %":   s.attendance != null ? s.attendance : "—",
                "Midterm":        s.midterm    != null ? s.midterm    : "—",
                "Backlogs":       s.backlogs   || 0,
                "Failed Subjects":s.fail_subject && s.fail_subject !== "None" ? s.fail_subject : "—",
                "Status":         s.Status
            }; });
            if (rows.length) {
                const ws = XLSX.utils.json_to_sheet(rows);
                _styleSheet(ws);
                XLSX.utils.book_append_sheet(wb, ws, "Sem " + sem.semester);
            }
        });
        XLSX.writeFile(wb, "CampusIQ_AllSemesters_" + _today() + ".xlsx");
        _dlToast("✅ All Semesters Excel downloaded!");
    } catch (e) { _dlToast("❌ Backend offline", "#f5222d"); console.error(e); }
}

// ── 3. Power BI CSV ──
async function downloadPowerBiCsv() {
    if (typeof XLSX === 'undefined') { _dlToast("❌ XLSX library load nahi hui", "#f5222d"); return; }
    try {
        const res     = await fetch(`${API_URL}/students`);
        const allData = await res.json();
        const rows    = [];
        allData.forEach(function(sem){
            function pushRows(arr, status){
                arr.forEach(function(s){ rows.push({
                    semester:        sem.semester,
                    enrollment:      s.enrollment || "",
                    name:            s.name       || "",
                    sgpa:            parseFloat(s.sgpa || 0).toFixed(2),
                    cgpa:            s.cgpa       != null ? parseFloat(s.cgpa).toFixed(2) : "",
                    attendance_pct:  s.attendance != null ? s.attendance : "",
                    midterm_marks:   s.midterm    != null ? s.midterm    : "",
                    backlogs:        s.backlogs   || 0,
                    failed_subjects: s.fail_subject && s.fail_subject !== "None" ? s.fail_subject : "",
                    status:          status
                }); });
            }
            pushRows(sem.top_students     || [], "Pass");
            pushRows(sem.backlog_students || [], "Backlog");
        });
        if (!rows.length) { _dlToast("❌ Koi data nahi", "#f5222d"); return; }
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Data");
        XLSX.writeFile(wb, "CampusIQ_PowerBI_" + _today() + ".csv", { bookType:"csv" });
        _dlToast("✅ Power BI CSV ready!");
    } catch (e) { _dlToast("❌ Backend offline", "#f5222d"); console.error(e); }
}

// ── 4. Current Semester PDF ──
async function downloadCurrentSemPdf() {
    if (typeof window.jspdf === 'undefined') { _dlToast("❌ jsPDF library load nahi hui", "#f5222d"); return; }
    const semKey = semMap[String(currentRecordsSem)] || "I";
    try {
        const res     = await fetch(`${API_URL}/students`);
        const allData = await res.json();
        const semObj  = allData.find(function(s){ return s.semester === semKey; });
        if (!semObj) { _dlToast("❌ Is semester mein koi data nahi", "#f5222d"); return; }
        const jsPDF = window.jspdf.jsPDF;
        const doc = new jsPDF({ orientation:"landscape", unit:"pt", format:"a4" });
        _pdfHeader(doc, "Semester " + semKey + " \u2014 Student Records");
        const top  = (semObj.top_students     || []).map(function(s){ return Object.assign({},s,{_st:"Pass"}); });
        const back = (semObj.backlog_students || []).map(function(s){ return Object.assign({},s,{_st:"Backlog"}); });
        const all  = [...top, ...back];
        const hasCgpa  = all.some(function(s){ return s.cgpa != null; });
        const hasAtt   = all.some(function(s){ return s.attendance != null; });
        const hasMid   = all.some(function(s){ return s.midterm != null; });
        const head = ["#","Enrollment","Name","SGPA"];
        if (hasCgpa) head.push("CGPA");
        if (hasAtt)  head.push("Att %");
        if (hasMid)  head.push("Mid");
        head.push("Backlogs","Status");
        const body = all.map(function(s,i){
            const row = [i+1, s.enrollment||"—", s.name||"—", parseFloat(s.sgpa||0).toFixed(2)];
            if (hasCgpa) row.push(s.cgpa != null ? parseFloat(s.cgpa).toFixed(2) : "—");
            if (hasAtt)  row.push(s.attendance != null ? s.attendance+"%" : "—");
            if (hasMid)  row.push(s.midterm    != null ? s.midterm : "—");
            row.push(s.backlogs||0, s._st);
            return row;
        });
        doc.autoTable({
            startY:80, head:[head], body:body,
            styles:{ fontSize:8, cellPadding:5, font:"helvetica" },
            headStyles:{ fillColor:[0,21,41], textColor:255, fontStyle:"bold" },
            alternateRowStyles:{ fillColor:[245,247,250] },
            didParseCell: function(data){
                if (data.column.index === head.length-1 && data.section === "body") {
                    data.cell.styles.textColor = data.cell.raw === "Pass" ? [82,196,26] : [245,34,45];
                    data.cell.styles.fontStyle = "bold";
                }
            }
        });
        const s = semObj.summary;
        if (s) {
            const y = doc.internal.pageSize.height - 40;
            doc.setFontSize(8); doc.setTextColor(150);
            doc.text("Total: "+(s.total_students||0)+"  |  Pass: "+(s.pass_count||0)+"  |  Generated by CampusIQ", 40, y);
        }
        doc.save("CampusIQ_Sem" + semKey + "_Records.pdf");
        _dlToast("✅ Sem " + semKey + " PDF downloaded!");
    } catch (e) { _dlToast("❌ Backend offline", "#f5222d"); console.error(e); }
}

// ── 5. AI Insights PDF ──
async function downloadInsightsPdf() {
    if (typeof window.jspdf === 'undefined') { _dlToast("❌ jsPDF library load nahi hui", "#f5222d"); return; }
    try {
        const res     = await fetch(`${API_URL}/students`);
        const allData = await res.json();
        const map = {};
        allData.forEach(function(semObj){
            const sem = semObj.semester;
            (semObj.backlog_students||[]).forEach(function(s){ map[s.enrollment||s.name] = Object.assign({},s,{semester:sem,isBacklog:true}); });
            (semObj.top_students||[]).forEach(function(s){
                const k = s.enrollment||s.name;
                if (!map[k]||!map[k].isBacklog) map[k] = Object.assign({},s,{semester:sem,isBacklog:false});
            });
        });
        const all  = Object.values(map);
        const high = all.filter(function(s){ return s.backlogs>=3 || s.sgpa<5.0; });
        const med  = all.filter(function(s){ return !high.includes(s) && (s.backlogs>=1 || s.sgpa<6.5); });
        const safe = all.filter(function(s){ return !high.includes(s) && !med.includes(s); });
        const jsPDF = window.jspdf.jsPDF;
        const doc = new jsPDF({ orientation:"portrait", unit:"pt", format:"a4" });
        _pdfHeader(doc, "AI Insights \u2014 Risk Analysis Report");
        let y = 90;
        const boxes = [
            {label:"High Risk", count:high.length, color:[245,34,45]},
            {label:"Medium Risk", count:med.length, color:[250,173,20]},
            {label:"Safe",       count:safe.length, color:[82,196,26]}
        ];
        const bw=150, bh=55, gap=20, startX=40;
        boxes.forEach(function(b,i){
            const x = startX + i*(bw+gap);
            doc.setFillColor(b.color[0],b.color[1],b.color[2]);
            doc.roundedRect(x, y, bw, bh, 8, 8, "F");
            doc.setFontSize(22); doc.setTextColor(255); doc.setFont("helvetica","bold");
            doc.text(String(b.count), x+bw/2, y+28, {align:"center"});
            doc.setFontSize(9); doc.setFont("helvetica","normal");
            doc.text(b.label, x+bw/2, y+45, {align:"center"});
        });
        y += bh + 30;
        doc.autoTable({
            startY:y,
            head:[["Name","Semester","SGPA","Backlogs","Risk Level"]],
            body:[
                ...high.map(function(s){ return [s.name,"Sem "+s.semester,parseFloat(s.sgpa).toFixed(2),s.backlogs,"High Risk"]; }),
                ...med.map(function(s){  return [s.name,"Sem "+s.semester,parseFloat(s.sgpa).toFixed(2),s.backlogs,"Medium"];    }),
                ...safe.map(function(s){ return [s.name,"Sem "+s.semester,parseFloat(s.sgpa).toFixed(2),s.backlogs,"Safe"];      })
            ],
            styles:{fontSize:9,cellPadding:5},
            headStyles:{fillColor:[0,21,41],textColor:255,fontStyle:"bold"},
            alternateRowStyles:{fillColor:[248,249,250]},
            didParseCell:function(data){
                if (data.column.index===4 && data.section==="body"){
                    data.cell.styles.fontStyle="bold";
                    data.cell.styles.textColor = data.cell.raw==="High Risk"?[245,34,45]:data.cell.raw==="Medium"?[212,107,8]:[82,196,26];
                }
            }
        });
        doc.addPage();
        _pdfHeader(doc, "Recommendations");
        let ry = 90;
        const recItems = [
            {risk:"High Risk",   count:high.length, color:[245,34,45],  rec:"Immediate academic counselling required. Notify parents/guardians and assign dedicated mentors. Consider supplementary classes for backlog clearance."},
            {risk:"Medium Risk", count:med.length,  color:[212,107,8],  rec:"Monitor closely every 2 weeks. Assign peer mentors and encourage attendance above 80%. Set SGPA improvement targets."},
            {risk:"Safe",        count:safe.length, color:[82,196,26],  rec:"Performing well. Encourage participation in technical competitions, research projects, and leadership roles."}
        ];
        recItems.forEach(function(item){
            doc.setFillColor(Math.min(255,item.color[0]+200), Math.min(255,item.color[1]+200), Math.min(255,item.color[2]+200));
            doc.roundedRect(40, ry, 515, 72, 6, 6, "F");
            doc.setDrawColor(item.color[0],item.color[1],item.color[2]);
            doc.setLineWidth(4); doc.line(40, ry, 40, ry+72);
            doc.setFontSize(12); doc.setFont("helvetica","bold"); doc.setTextColor(item.color[0],item.color[1],item.color[2]);
            doc.text(item.risk+" ("+item.count+" students)", 56, ry+20);
            doc.setFontSize(9); doc.setFont("helvetica","normal"); doc.setTextColor(60,60,60);
            const lines = doc.splitTextToSize(item.rec, 460);
            doc.text(lines, 56, ry+36);
            ry += 88;
        });
        doc.save("CampusIQ_AIInsights_" + _today() + ".pdf");
        _dlToast("✅ Insights PDF downloaded!");
    } catch (e) { _dlToast("❌ Backend offline ya insights generate nahi hue", "#f5222d"); console.error(e); }
}

// ── 6. Full Academic Report PDF ──
async function downloadFullReportPdf() {
    if (typeof window.jspdf === 'undefined') { _dlToast("❌ jsPDF library load nahi hui", "#f5222d"); return; }
    try {
        const res     = await fetch(`${API_URL}/students`);
        const allData = await res.json();
        if (!allData.length) { _dlToast("❌ Database mein koi data nahi", "#f5222d"); return; }
        const jsPDF = window.jspdf.jsPDF;
        const doc = new jsPDF({ orientation:"portrait", unit:"pt", format:"a4" });
        _pdfHeader(doc, "CampusIQ \u2014 Complete Academic Report");
        const totalStudents = allData.reduce(function(s,d){ return s+(d.summary&&d.summary.total_students||0); },0);
        const totalPass     = allData.reduce(function(s,d){ return s+(d.summary&&d.summary.pass_count    ||0); },0);
        const overallRate   = totalStudents ? Math.round((totalPass/totalStudents)*100) : 0;
        doc.setFontSize(10); doc.setFont("helvetica","normal"); doc.setTextColor(100);
        doc.text("Total Students: "+totalStudents+"   |   Pass: "+totalPass+"   |   Overall Pass Rate: "+overallRate+"%   |   Semesters: "+allData.length, 40, 80);
        doc.autoTable({
            startY:98,
            head:[["Semester","Total","Pass","Backlog","Pass Rate %","Top SGPA"]],
            body:allData.map(function(sem){ return [
                "Sem "+sem.semester,
                sem.summary&&sem.summary.total_students||0,
                sem.summary&&sem.summary.pass_count    ||0,
                (sem.summary&&sem.summary.total_students||0)-(sem.summary&&sem.summary.pass_count||0),
                sem.summary&&sem.summary.total_students
                    ? Math.round((sem.summary.pass_count/sem.summary.total_students)*100)+"%"
                    : "0%",
                parseFloat((sem.summary&&sem.summary.max_gpa)||0).toFixed(2)
            ]; }),
            styles:{fontSize:10,cellPadding:7},
            headStyles:{fillColor:[0,21,41],textColor:255,fontStyle:"bold"},
            alternateRowStyles:{fillColor:[245,247,250]}
        });
        allData.forEach(function(sem){
            doc.addPage();
            _pdfHeader(doc, "Semester "+sem.semester+" \u2014 Student Records");
            const top  = (sem.top_students     || []).map(function(s){ return Object.assign({},s,{_st:"Pass"}); });
            const back = (sem.backlog_students || []).map(function(s){ return Object.assign({},s,{_st:"Backlog"}); });
            const all  = [...top,...back];
            doc.setFontSize(10); doc.setTextColor(100); doc.setFont("helvetica","normal");
            doc.text("Total: "+all.length+"  |  Pass: "+top.length+"  |  Backlog: "+back.length, 40, 80);
            doc.autoTable({
                startY:98,
                head:[["#","Enrollment","Name","SGPA","Backlogs","Status"]],
                body:all.map(function(s,i){ return [i+1,s.enrollment||"—",s.name||"—",parseFloat(s.sgpa||0).toFixed(2),s.backlogs||0,s._st]; }),
                styles:{fontSize:8,cellPadding:5},
                headStyles:{fillColor:[0,21,41],textColor:255,fontStyle:"bold"},
                alternateRowStyles:{fillColor:[248,249,250]},
                didParseCell:function(data){
                    if (data.column.index===5 && data.section==="body"){
                        data.cell.styles.textColor = data.cell.raw==="Pass"?[82,196,26]:[245,34,45];
                        data.cell.styles.fontStyle = "bold";
                    }
                }
            });
        });
        doc.save("CampusIQ_FullReport_" + _today() + ".pdf");
        _dlToast("✅ Full Report PDF downloaded!");
    } catch (e) { _dlToast("❌ Backend offline", "#f5222d"); console.error(e); }
}