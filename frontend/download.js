// ═══════════════════════════════════════════════════════════════
//  download.js — CampusIQ Download System
//  Excel (XLSX) + PDF downloads for Student Records & AI Insights
//  
//  SETUP: index.html ke <head> mein add karo:
//  <script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"></script>
//  <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
//  <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js"></script>
//  <script src="download.js"></script>
// ═══════════════════════════════════════════════════════════════

const API_URL_DL = "https://campus-iq-backend-production-070a.up.railway.app/api";
const semMapDL   = {"1":"I","2":"II","3":"III","4":"IV","5":"V","6":"VI","7":"VII","8":"VIII"};

// ───────────────────────────────────────────────────────────────
//  UTILITY: toast notification
// ───────────────────────────────────────────────────────────────
function _dlToast(msg, color = "#52c41a") {
    const t = document.createElement("div");
    t.textContent = msg;
    Object.assign(t.style, {
        position:"fixed", bottom:"28px", right:"28px", zIndex:99999,
        background: color, color:"#fff", padding:"12px 22px",
        borderRadius:"10px", fontFamily:"DM Sans, sans-serif",
        fontSize:"14px", fontWeight:"500", boxShadow:"0 4px 16px rgba(0,0,0,0.18)",
        animation:"slideDown 0.3s ease", transition:"opacity 0.4s"
    });
    document.body.appendChild(t);
    setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 400); }, 2800);
}

// ───────────────────────────────────────────────────────────────
//  1.  CURRENT SEMESTER EXCEL  (Student Records page ka button)
// ───────────────────────────────────────────────────────────────
async function downloadCurrentSemExcel() {
    const semKey = semMapDL[String(currentRecordsSem)] || "I";
    try {
        const res     = await fetch(`${API_URL_DL}/students`);
        const allData = await res.json();
        const semObj  = allData.find(s => s.semester === semKey);
        if (!semObj) { _dlToast("❌ Koi data nahi is semester mein", "#f5222d"); return; }

        const top  = (semObj.top_students     || []).map(s => ({...s, Status: "Pass"}));
        const back = (semObj.backlog_students || []).map(s => ({...s, Status: "Backlog"}));
        const rows = [...top, ...back].map((s, i) => ({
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
        }));

        const ws  = XLSX.utils.json_to_sheet(rows);
        _styleSheet(ws, rows.length);
        const wb  = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, `Sem ${semKey}`);
        XLSX.writeFile(wb, `CampusIQ_Sem${semKey}_Students.xlsx`);
        _dlToast(`✅ Sem ${semKey} Excel downloaded!`);
    } catch (e) { _dlToast("❌ Backend offline", "#f5222d"); console.error(e); }
}

// ───────────────────────────────────────────────────────────────
//  2.  ALL SEMESTERS EXCEL  (Downloads page / Overview)
// ───────────────────────────────────────────────────────────────
async function downloadAllSemExcel() {
    try {
        const res     = await fetch(`${API_URL_DL}/students`);
        const allData = await res.json();
        if (!allData.length) { _dlToast("❌ Koi data nahi database mein", "#f5222d"); return; }

        const wb = XLSX.utils.book_new();

        // Sheet 1: Summary across semesters
        const summaryRows = allData.map(sem => ({
            "Semester":        sem.semester,
            "Total Students":  sem.summary?.total_students || 0,
            "Pass Count":      sem.summary?.pass_count     || 0,
            "Backlog Count":   (sem.summary?.total_students || 0) - (sem.summary?.pass_count || 0),
            "Pass Rate %":     sem.summary?.total_students
                                 ? Math.round((sem.summary.pass_count / sem.summary.total_students) * 100)
                                 : 0,
            "Top SGPA":        parseFloat(sem.summary?.max_gpa || 0).toFixed(2),
            "Avg SGPA":        parseFloat(sem.summary?.avg_gpa || 0).toFixed(2)
        }));
        const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
        _styleSheet(wsSummary, summaryRows.length);
        XLSX.utils.book_append_sheet(wb, wsSummary, "📊 Summary");

        // Individual semester sheets
        allData.forEach(sem => {
            const top  = (sem.top_students     || []).map(s => ({...s, Status: "Pass"}));
            const back = (sem.backlog_students || []).map(s => ({...s, Status: "Backlog"}));
            const rows = [...top, ...back].map((s, i) => ({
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
            }));
            if (rows.length) {
                const ws = XLSX.utils.json_to_sheet(rows);
                _styleSheet(ws, rows.length);
                XLSX.utils.book_append_sheet(wb, ws, `Sem ${sem.semester}`);
            }
        });

        XLSX.writeFile(wb, `CampusIQ_AllSemesters_${_today()}.xlsx`);
        _dlToast("✅ All Semesters Excel downloaded!");
    } catch (e) { _dlToast("❌ Backend offline", "#f5222d"); console.error(e); }
}

// ───────────────────────────────────────────────────────────────
//  3.  POWER BI CSV  (comma-separated, flat, all rows)
// ───────────────────────────────────────────────────────────────
async function downloadPowerBiCsv() {
    try {
        const res     = await fetch(`${API_URL_DL}/students`);
        const allData = await res.json();
        const rows    = [];

        allData.forEach(sem => {
            const pushRows = (arr, status) => arr.forEach(s => rows.push({
                semester:        sem.semester,
                enrollment:      s.enrollment || "",
                name:            s.name       || "",
                sgpa:            parseFloat(s.sgpa || 0).toFixed(2),
                cgpa:            s.cgpa       != null ? parseFloat(s.cgpa).toFixed(2) : "",
                attendance_pct:  s.attendance != null ? s.attendance : "",
                midterm_marks:   s.midterm    != null ? s.midterm    : "",
                backlogs:        s.backlogs   || 0,
                failed_subjects: s.fail_subject && s.fail_subject !== "None" ? s.fail_subject : "",
                status
            }));
            pushRows(sem.top_students     || [], "Pass");
            pushRows(sem.backlog_students || [], "Backlog");
        });

        if (!rows.length) { _dlToast("❌ Koi data nahi", "#f5222d"); return; }

        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Data");
        XLSX.writeFile(wb, `CampusIQ_PowerBI_${_today()}.csv`, { bookType: "csv" });
        _dlToast("✅ Power BI CSV ready!");
    } catch (e) { _dlToast("❌ Backend offline", "#f5222d"); console.error(e); }
}

// ───────────────────────────────────────────────────────────────
//  4.  CURRENT SEMESTER PDF  (Student Records)
// ───────────────────────────────────────────────────────────────
async function downloadCurrentSemPdf() {
    const semKey = semMapDL[String(currentRecordsSem)] || "I";
    try {
        const res     = await fetch(`${API_URL_DL}/students`);
        const allData = await res.json();
        const semObj  = allData.find(s => s.semester === semKey);
        if (!semObj) { _dlToast("❌ Koi data nahi is semester mein", "#f5222d"); return; }

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
        _pdfHeader(doc, `Semester ${semKey} — Student Records`);

        const top  = (semObj.top_students     || []).map(s => ({...s, _st: "Pass"}));
        const back = (semObj.backlog_students || []).map(s => ({...s, _st: "Backlog"}));
        const all  = [...top, ...back];
        const hasCgpa  = all.some(s => s.cgpa       != null);
        const hasAtt   = all.some(s => s.attendance != null);
        const hasMid   = all.some(s => s.midterm    != null);

        const head = ["#","Enrollment","Name","SGPA"];
        if (hasCgpa) head.push("CGPA");
        if (hasAtt)  head.push("Att %");
        if (hasMid)  head.push("Mid");
        head.push("Backlogs","Status");

        const body = all.map((s, i) => {
            const row = [i+1, s.enrollment||"—", s.name||"—", parseFloat(s.sgpa||0).toFixed(2)];
            if (hasCgpa) row.push(s.cgpa != null ? parseFloat(s.cgpa).toFixed(2) : "—");
            if (hasAtt)  row.push(s.attendance != null ? s.attendance+"%" : "—");
            if (hasMid)  row.push(s.midterm    != null ? s.midterm : "—");
            row.push(s.backlogs||0, s._st);
            return row;
        });

        doc.autoTable({
            startY: 80, head: [head], body,
            styles: { fontSize: 8, cellPadding: 5, font: "helvetica" },
            headStyles: { fillColor: [0, 21, 41], textColor: 255, fontStyle: "bold" },
            alternateRowStyles: { fillColor: [245, 247, 250] },
            didParseCell: (data) => {
                if (data.column.index === head.length - 1 && data.section === "body") {
                    const v = data.cell.raw;
                    data.cell.styles.textColor = v === "Pass" ? [82, 196, 26] : [245, 34, 45];
                    data.cell.styles.fontStyle = "bold";
                }
            }
        });

        _pdfFooter(doc, semObj.summary);
        doc.save(`CampusIQ_Sem${semKey}_Records.pdf`);
        _dlToast(`✅ Sem ${semKey} PDF downloaded!`);
    } catch (e) { _dlToast("❌ Backend offline", "#f5222d"); console.error(e); }
}

// ───────────────────────────────────────────────────────────────
//  5.  AI INSIGHTS PDF
// ───────────────────────────────────────────────────────────────
async function downloadInsightsPdf() {
    try {
        const res     = await fetch(`${API_URL_DL}/students`);
        const allData = await res.json();
        const map     = {};

        allData.forEach(semObj => {
            const sem = semObj.semester;
            (semObj.backlog_students||[]).forEach(s => {
                map[s.enrollment||s.name] = {...s, semester:sem, isBacklog:true};
            });
            (semObj.top_students||[]).forEach(s => {
                const k = s.enrollment||s.name;
                if (!map[k] || !map[k].isBacklog)
                    map[k] = {...s, semester:sem, isBacklog:false};
            });
        });

        const all  = Object.values(map);
        const high = all.filter(s => s.backlogs >= 3 || s.sgpa < 5.0);
        const med  = all.filter(s => !high.includes(s) && (s.backlogs >= 1 || s.sgpa < 6.5));
        const safe = all.filter(s => !high.includes(s) && !med.includes(s));

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
        _pdfHeader(doc, "AI Insights — Risk Analysis Report");

        // Summary boxes
        let y = 90;
        const boxes = [
            { label: "🔴 High Risk", count: high.length, color: [245, 34, 45] },
            { label: "🟡 Medium Risk", count: med.length,  color: [250, 173, 20] },
            { label: "🟢 Safe",       count: safe.length, color: [82, 196, 26] }
        ];
        const bw = 150, bh = 55, gap = 20, startX = 40;
        boxes.forEach((b, i) => {
            const x = startX + i * (bw + gap);
            doc.setFillColor(...b.color);
            doc.roundedRect(x, y, bw, bh, 8, 8, "F");
            doc.setFontSize(22); doc.setTextColor(255); doc.setFont("helvetica","bold");
            doc.text(String(b.count), x + bw/2, y + 28, { align:"center" });
            doc.setFontSize(9); doc.setFont("helvetica","normal");
            doc.text(b.label, x + bw/2, y + 45, { align:"center" });
        });

        y += bh + 30;

        // Full risk table
        doc.autoTable({
            startY: y,
            head: [["Name","Semester","SGPA","Backlogs","Risk Level"]],
            body: [
                ...high.map(s => [s.name, "Sem "+s.semester, parseFloat(s.sgpa).toFixed(2), s.backlogs, "High Risk"]),
                ...med.map(s  => [s.name, "Sem "+s.semester, parseFloat(s.sgpa).toFixed(2), s.backlogs, "Medium"]),
                ...safe.map(s => [s.name, "Sem "+s.semester, parseFloat(s.sgpa).toFixed(2), s.backlogs, "Safe"])
            ],
            styles: { fontSize: 9, cellPadding: 5 },
            headStyles: { fillColor: [0, 21, 41], textColor: 255, fontStyle: "bold" },
            alternateRowStyles: { fillColor: [248, 249, 250] },
            didParseCell: (data) => {
                if (data.column.index === 4 && data.section === "body") {
                    const v = data.cell.raw;
                    data.cell.styles.fontStyle = "bold";
                    data.cell.styles.textColor =
                        v === "High Risk" ? [245,34,45] :
                        v === "Medium"    ? [212,107,8] :
                        [82,196,26];
                }
            }
        });

        // Recommendations page
        doc.addPage();
        _pdfHeader(doc, "Recommendations");
        let ry = 90;

        const recItems = [
            { risk:"High Risk", count:high.length, color:[245,34,45],
              rec:"Immediate academic counselling required. Notify parents/guardians and assign dedicated mentors. Consider supplementary classes for backlog clearance." },
            { risk:"Medium Risk", count:med.length, color:[212,107,8],
              rec:"Monitor closely every 2 weeks. Assign peer mentors and encourage attendance above 80%. Set SGPA improvement targets." },
            { risk:"Safe", count:safe.length, color:[82,196,26],
              rec:"Performing well. Encourage participation in technical competitions, research projects, and leadership roles." }
        ];

        recItems.forEach(item => {
            doc.setFillColor(...item.color.map(c => Math.min(255, c + 200)));
            doc.roundedRect(40, ry, 515, 70, 6, 6, "F");
            doc.setDrawColor(...item.color);
            doc.setLineWidth(4);
            doc.line(40, ry, 40, ry + 70);
            doc.setFontSize(12); doc.setFont("helvetica","bold");
            doc.setTextColor(...item.color);
            doc.text(`${item.risk} (${item.count} students)`, 56, ry + 20);
            doc.setFontSize(9); doc.setFont("helvetica","normal");
            doc.setTextColor(60, 60, 60);
            const lines = doc.splitTextToSize(item.rec, 460);
            doc.text(lines, 56, ry + 36);
            ry += 85;
        });

        doc.save(`CampusIQ_AIInsights_${_today()}.pdf`);
        _dlToast("✅ Insights PDF downloaded!");
    } catch (e) { _dlToast("❌ Backend offline ya insights generate nahi hue", "#f5222d"); console.error(e); }
}

// ───────────────────────────────────────────────────────────────
//  6.  FULL REPORT PDF  (all semesters summary)
// ───────────────────────────────────────────────────────────────
async function downloadFullReportPdf() {
    try {
        const res     = await fetch(`${API_URL_DL}/students`);
        const allData = await res.json();
        if (!allData.length) { _dlToast("❌ Koi data nahi", "#f5222d"); return; }

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
        _pdfHeader(doc, "CampusIQ — Complete Academic Report");

        // Overall stats
        const totalStudents = allData.reduce((s, d) => s + (d.summary?.total_students||0), 0);
        const totalPass     = allData.reduce((s, d) => s + (d.summary?.pass_count    ||0), 0);
        const overallRate   = totalStudents ? Math.round((totalPass/totalStudents)*100) : 0;

        doc.setFontSize(11); doc.setFont("helvetica","normal"); doc.setTextColor(100);
        doc.text(`Total Students: ${totalStudents}   |   Pass: ${totalPass}   |   Overall Pass Rate: ${overallRate}%   |   Semesters: ${allData.length}`, 40, 82);

        // Summary table
        doc.autoTable({
            startY: 100,
            head: [["Semester","Total","Pass","Backlog","Pass Rate %","Top SGPA"]],
            body: allData.map(sem => [
                "Sem " + sem.semester,
                sem.summary?.total_students || 0,
                sem.summary?.pass_count     || 0,
                (sem.summary?.total_students||0) - (sem.summary?.pass_count||0),
                sem.summary?.total_students
                    ? Math.round((sem.summary.pass_count/sem.summary.total_students)*100) + "%"
                    : "0%",
                parseFloat(sem.summary?.max_gpa || 0).toFixed(2)
            ]),
            styles: { fontSize: 10, cellPadding: 7 },
            headStyles: { fillColor: [0, 21, 41], textColor: 255, fontStyle: "bold" },
            alternateRowStyles: { fillColor: [245, 247, 250] },
            columnStyles: { 4: { fontStyle:"bold" } }
        });

        // Per-semester student pages
        allData.forEach(sem => {
            doc.addPage();
            _pdfHeader(doc, `Semester ${sem.semester} — Student Records`);

            const top  = (sem.top_students     || []).map(s => ({...s, _st:"Pass"}));
            const back = (sem.backlog_students || []).map(s => ({...s, _st:"Backlog"}));
            const all  = [...top, ...back];

            doc.setFontSize(10); doc.setTextColor(100); doc.setFont("helvetica","normal");
            doc.text(`Total: ${all.length}  |  Pass: ${top.length}  |  Backlog: ${back.length}`, 40, 82);

            doc.autoTable({
                startY: 100,
                head: [["#","Enrollment","Name","SGPA","Backlogs","Status"]],
                body: all.map((s, i) => [
                    i+1, s.enrollment||"—", s.name||"—",
                    parseFloat(s.sgpa||0).toFixed(2), s.backlogs||0, s._st
                ]),
                styles: { fontSize: 8, cellPadding: 5 },
                headStyles: { fillColor: [0, 21, 41], textColor: 255, fontStyle: "bold" },
                alternateRowStyles: { fillColor: [248, 249, 250] },
                didParseCell: (data) => {
                    if (data.column.index === 5 && data.section === "body") {
                        data.cell.styles.textColor = data.cell.raw === "Pass" ? [82,196,26] : [245,34,45];
                        data.cell.styles.fontStyle = "bold";
                    }
                }
            });
        });

        doc.save(`CampusIQ_FullReport_${_today()}.pdf`);
        _dlToast("✅ Full Report PDF downloaded!");
    } catch (e) { _dlToast("❌ Backend offline", "#f5222d"); console.error(e); }
}

// ───────────────────────────────────────────────────────────────
//  PRIVATE HELPERS
// ───────────────────────────────────────────────────────────────
function _today() {
    return new Date().toISOString().slice(0, 10);
}

function _styleSheet(ws, rowCount) {
    // Set column widths
    ws['!cols'] = [
        {wch:4},{wch:16},{wch:24},{wch:8},{wch:8},{wch:12},{wch:10},{wch:9},{wch:24},{wch:10}
    ];
}

function _pdfHeader(doc, title) {
    // Dark navy header bar
    doc.setFillColor(0, 21, 41);
    doc.rect(0, 0, doc.internal.pageSize.width, 62, "F");
    doc.setFontSize(8); doc.setFont("helvetica","normal"); doc.setTextColor(150,180,220);
    doc.text("CampusIQ  •  GGITS Academic Platform", 40, 18);
    doc.setFontSize(16); doc.setFont("helvetica","bold"); doc.setTextColor(255,255,255);
    doc.text(title, 40, 42);
    doc.setFontSize(8); doc.setTextColor(150,180,220);
    doc.text(_today(), doc.internal.pageSize.width - 40, 42, { align:"right" });
    doc.setTextColor(40,40,40);
}

function _pdfFooter(doc, summary) {
    if (!summary) return;
    const y = doc.internal.pageSize.height - 40;
    doc.setFontSize(8); doc.setTextColor(150);
    doc.text(
        `Total: ${summary.total_students||0}  |  Pass: ${summary.pass_count||0}  |  Generated by CampusIQ`,
        40, y
    );
}