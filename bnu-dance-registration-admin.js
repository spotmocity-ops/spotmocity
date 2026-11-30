(() => {
    const list = document.getElementById('bnu-dance-registration-admin-list');
    const message = document.getElementById('bnu-dance-registration-admin-message');
    const refresh = document.getElementById('bnu-dance-registration-refresh');
    const exportButton = document.getElementById('bnu-dance-registration-export');
    const total = document.getElementById('bnu-dance-count-all');
    const completed = document.getElementById('bnu-dance-count-completed');
    const estimatedTotal = document.getElementById('bnu-dance-estimated-total');
    const courseStats = document.getElementById('bnu-dance-course-stats');
    if (!list || !message || !refresh || !exportButton || !total || !completed || !estimatedTotal || !courseStats) return;

    const common = window.registrationAdminCommon;
    const courseNames = {
        1: '課程一：中國舞一至三級',
        2: '課程二：中國舞三級',
        3: '課程三：中國舞四至五級',
        4: '課程四：中國舞五級',
        5: '課程五：中國舞六級復修班'
    };
    const coursePrices = { 1: 4840, 2: 1840, 3: 5175, 4: 2710, 5: 2010 };
    const statusNames = { pending: '待處理', enrolled: '已完成報名', completed: '完成課程', excluded: '不納入' };
    const statusClasses = {
        pending: 'bg-amber-50 text-amber-800',
        enrolled: 'bg-blue-50 text-blue-800',
        completed: 'bg-green-50 text-green-800',
        excluded: 'bg-red-50 text-red-800'
    };
    let registrations = [];
    let loadingSequence = 0;

    function formatMop(amount) {
        return `MOP ${Number(amount).toLocaleString('en-US')}`;
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[character]);
    }

    function showMessage(text, success = false) {
        common.showMessage(message, text, success);
    }

    function showError(error, fallback) {
        common.showError(message, error, fallback, loadRegistrations);
    }

    function renderCourseStats(loading = false) {
        const counts = Object.fromEntries(Object.keys(courseNames).map(courseId => [
            courseId,
            { total: 0, pending: 0, enrolled: 0, completed: 0, excluded: 0 }
        ]));
        if (!loading) {
            registrations.forEach(registration => {
                const courseCount = counts[String(registration.course_id)];
                if (!courseCount) return;
                const status = statusNames[registration.registration_status]
                    ? registration.registration_status
                    : 'pending';
                courseCount.total += 1;
                courseCount[status] += 1;
            });
        }
        const estimatedAmount = Object.entries(counts).reduce((sum, [courseId, courseCount]) =>
            sum + (courseCount.total - courseCount.excluded) * coursePrices[courseId], 0);
        estimatedTotal.textContent = loading ? '—' : formatMop(estimatedAmount);

        courseStats.innerHTML = Object.entries(courseNames).map(([courseId, courseName]) => {
            const courseCount = counts[courseId];
            const display = value => loading ? '—' : String(value);
            const estimatedCourseAmount = (courseCount.total - courseCount.excluded) * coursePrices[courseId];
            return `<article class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div class="flex items-start justify-between gap-3">
                    <h3 class="text-sm font-bold leading-5 text-slate-800">${escapeHtml(courseName)}</h3>
                    <p class="shrink-0 text-right text-xl font-extrabold text-slate-900">${display(courseCount.total)}<span class="ml-1 text-xs font-semibold text-slate-500">筆</span></p>
                </div>
                <p class="mt-1 text-xs text-slate-500">報名總筆數（含不納入）</p>
                <div class="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
                    <p class="text-slate-600">課程費用：${formatMop(coursePrices[courseId])} / 人</p>
                    <p class="mt-1 font-bold text-blue-800">預計收費（不計不納入）：${loading ? '—' : formatMop(estimatedCourseAmount)}</p>
                </div>
                <div class="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-center">
                    <div><p class="text-[11px] text-slate-500">待處理</p><p class="mt-1 font-bold text-amber-700">${display(courseCount.pending)}</p></div>
                    <div><p class="text-[11px] text-slate-500">已完成報名</p><p class="mt-1 font-bold text-blue-700">${display(courseCount.enrolled)}</p></div>
                    <div><p class="text-[11px] text-slate-500">完成課程</p><p class="mt-1 font-bold text-green-700">${display(courseCount.completed)}</p></div>
                    <div><p class="text-[11px] text-slate-500">不納入</p><p class="mt-1 font-bold text-red-700">${display(courseCount.excluded)}</p></div>
                </div>
            </article>`;
        }).join('');
    }

    function csvCell(value) {
        const text = String(value ?? '');
        const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
        return `"${safeText.replace(/"/g, '""')}"`;
    }

    function exportRegistrations() {
        if (exportButton.disabled || !confirm('此 CSV 包含身份證編號、出生日期及聯絡資料，且不會匯出標記為「不納入」的報名。請確認您是獲授權人員，並妥善保存及傳送檔案。確定匯出？')) return;
        exportButton.disabled = true;
        try {
            const headers = [
                '報名編號', '報名時間', '課程', '課程費用（MOP）', '報名狀態',
                '中文姓名', '英文姓名', '國籍', '性別', '出生日期', '身份證編號',
                '聯絡電話', 'WeChat ID', '所屬機構／學校', '緊急聯絡人姓名', '緊急聯絡人電話',
                '報讀資格確認', '報名須知同意', '個資聲明同意', '證書編號', '完成課程日期'
            ];
            const rows = registrations.filter(registration => registration.registration_status !== 'excluded').map(registration => {
                const courseId = String(registration.course_id);
                const submittedAt = registration.submitted_at || '';
                return [
                    registration.reference_number,
                    submittedAt,
                    courseNames[courseId] || '課程資料有誤',
                    coursePrices[courseId] ?? '',
                    statusNames[registration.registration_status] || statusNames.pending,
                    registration.chinese_name,
                    registration.english_name,
                    registration.nationality,
                    registration.gender,
                    registration.birth_date,
                    registration.identity_number,
                    registration.phone,
                    registration.wechat_id,
                    registration.dance_school,
                    registration.emergency_name,
                    registration.emergency_phone,
                    registration.eligibility_consent ? '是' : '否',
                    registration.rules_consent ? '是' : '否',
                    registration.privacy_consent ? '是' : '否',
                    registration.certificate_number,
                    registration.completed_at || ''
                ];
            });
            const csv = `\uFEFF${[headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n')}`;
            const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `bnu-dance-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
            link.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
            showMessage('可納入的報名資料 CSV 已匯出；「不納入」資料未包含在檔案中。檔案含個人資料，請按個人資料保護要求安全保存及傳送。', true);
        } catch (error) {
            showError(error, 'CSV 匯出失敗。');
        } finally {
            exportButton.disabled = false;
        }
    }

    function registrationCard(registration) {
        const status = statusNames[registration.registration_status] ? registration.registration_status : 'pending';
        const contactPurged = !registration.phone && !registration.wechat_id &&
            !registration.emergency_name && !registration.emergency_phone;
        const statusOptions = Object.entries(statusNames).map(([value, label]) =>
            `<option value="${value}"${status === value ? ' selected' : ''}>${label}</option>`
        ).join('');
        return `<article class="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p class="text-sm font-bold text-slate-900">${escapeHtml(registration.reference_number)} · ${escapeHtml(registration.chinese_name)} / ${escapeHtml(registration.english_name)}</p>
                    <p class="mt-1 text-sm text-slate-600">${escapeHtml(courseNames[registration.course_id] || '課程資料有誤')} · ${escapeHtml(registration.submitted_at)}</p>
                </div>
                <span class="rounded-full px-3 py-1 text-xs font-bold ${statusClasses[status]}">${escapeHtml(statusNames[status])}</span>
            </div>
            <dl class="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div><dt class="text-xs text-slate-500">國籍／性別</dt><dd>${escapeHtml(registration.nationality)} · ${escapeHtml(registration.gender)}</dd></div>
                <div><dt class="text-xs text-slate-500">出生日期</dt><dd>${escapeHtml(registration.birth_date)}</dd></div>
                <div><dt class="text-xs text-slate-500">身份證編號</dt><dd class="break-all">${escapeHtml(registration.identity_number)}</dd></div>
                <div><dt class="text-xs text-slate-500">聯絡電話／WeChat</dt><dd>${contactPurged ? '已按保存期限清除' : `${escapeHtml(registration.phone)} / ${escapeHtml(registration.wechat_id)}`}</dd></div>
                <div><dt class="text-xs text-slate-500">舞蹈機構／學校</dt><dd>${escapeHtml(registration.dance_school || (contactPurged ? '已按保存期限清除' : '—'))}</dd></div>
                <div><dt class="text-xs text-slate-500">緊急聯絡人</dt><dd>${contactPurged ? '已按保存期限清除' : `${escapeHtml(registration.emergency_name)} · ${escapeHtml(registration.emergency_phone)}`}</dd></div>
            </dl>
            <div class="mt-4 grid gap-3 border-t pt-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
                <label class="text-xs font-semibold text-slate-600">報名狀態
                    <select data-status-for="${escapeHtml(registration.id)}" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900">${statusOptions}</select>
                </label>
                <label class="text-xs font-semibold text-slate-600">證書編號（如已核發）
                    <input data-certificate-for="${escapeHtml(registration.id)}" type="text" maxlength="120" value="${escapeHtml(registration.certificate_number)}" class="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900">
                </label>
                <button type="button" data-save-registration="${escapeHtml(registration.id)}" data-reference="${escapeHtml(registration.reference_number)}" class="self-end rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800">儲存</button>
            </div>
        </article>`;
    }

    async function loadRegistrations() {
        const sequence = ++loadingSequence;
        message.classList.add('hidden');
        total.textContent = '—';
        completed.textContent = '—';
        estimatedTotal.textContent = '—';
        exportButton.disabled = true;
        renderCourseStats(true);
        list.innerHTML = '<p class="rounded-lg bg-white p-6 text-center text-sm text-slate-500">載入中…</p>';
        try {
            const response = await common.requestApi('dance-course-list', {}, '無法載入舞蹈師資班報名資料。');
            const result = await response.json();
            if (sequence !== loadingSequence) return;
            if (!Array.isArray(result.registrations)) throw new Error('報名資料格式有誤，請重新整理。');
            registrations = result.registrations;
            total.textContent = String(registrations.length);
            completed.textContent = String(registrations.filter(item => item.registration_status === 'completed').length);
            exportButton.disabled = false;
            renderCourseStats();
            list.innerHTML = registrations.length
                ? registrations.map(registrationCard).join('')
                : '<p class="rounded-lg bg-white p-6 text-center text-sm text-slate-500">目前尚無報名資料。</p>';
        } catch (error) {
            if (sequence !== loadingSequence) return;
            registrations = [];
            total.textContent = '—';
            completed.textContent = '—';
            estimatedTotal.textContent = '—';
            exportButton.disabled = true;
            renderCourseStats(true);
            list.innerHTML = '';
            showError(error, '載入失敗。');
        }
    }

    async function saveRegistration(button) {
        const registrationId = button.dataset.saveRegistration;
        const statusInput = list.querySelector(`[data-status-for="${CSS.escape(registrationId)}"]`);
        const certificateInput = list.querySelector(`[data-certificate-for="${CSS.escape(registrationId)}"]`);
        if (!statusInput || !certificateInput) throw new Error('找不到報名資料欄位，請重新整理。');
        if (statusInput.value === 'excluded' && !confirm('確認將此報名標記為「不納入」？資料仍會保留在管理清單，但不會計入預計收費或 CSV 匯出。')) return;
        if (statusInput.value === 'completed' && !confirm('確認此學員已完成課程？完成狀態會依個資聲明保留核心名冊，並於一年後清除聯絡資料。')) return;

        button.disabled = true;
        try {
            await common.requestApi('dance-course-update', {
                registrationId,
                registrationStatus: statusInput.value,
                certificateNumber: certificateInput.value
            }, '無法更新舞蹈師資班報名資料。');
            showMessage(`報名編號 ${button.dataset.reference} 已更新。`, true);
            await loadRegistrations();
        } catch (error) {
            showError(error, '更新失敗。');
        } finally {
            button.disabled = false;
        }
    }

    refresh.addEventListener('click', loadRegistrations);
    exportButton.addEventListener('click', exportRegistrations);
    list.addEventListener('click', event => {
        const button = event.target.closest('[data-save-registration]');
        if (button) saveRegistration(button);
    });
    window.loadBnuDanceRegistrationsAdmin = loadRegistrations;
})();
