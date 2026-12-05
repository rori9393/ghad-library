'use strict';
(async () => {
    const $ = id => document.getElementById(id);
    const adminPage = location.pathname.endsWith('/admin.html');
    const content = $('admin-content');
    const categories = ['التمريض', 'الطوارئ', 'التحضيري', 'اللغة الإنجليزية', 'التدريب الميداني', 'مشاريع التخرج'];
    const style = document.createElement('style');
    style.textContent = `
        .portal-actions{display:flex;gap:12px;flex-wrap:wrap;margin:18px 0}
        .portal-actions button{width:auto;padding:10px 22px;margin:0}
        .portal-preview{max-width:100%;max-height:430px;object-fit:contain;border-radius:14px}
        .portal-text{white-space:pre-wrap;overflow-wrap:anywhere}
        .portal-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px}
        .portal-item{padding:22px;border:1px solid #dce5ec;border-radius:18px;background:white}
        .portal-item img{width:100%;height:190px;object-fit:contain}
        .portal-item h3{overflow-wrap:anywhere}
        .portal-green{background:#427638!important;color:white!important;border:0;border-radius:10px}
        .portal-status{margin:12px 0;color:#245a9c}
        .portal-error{color:#ad2430!important}
        .portal-filter{margin-bottom:20px}
        .library-sidebar [data-logout]{text-align:right;color:white;background:transparent;border:1px solid #ffffff55;padding:12px;border-radius:12px}
        #announcement-body{white-space:pre-wrap;overflow-wrap:anywhere}
        .portal-check{display:flex;gap:10px;align-items:center;margin:16px 0}
        .portal-check input{width:auto}
        .portal-editor{margin-top:22px}
    `;
    document.head.append(style);
    let db, authorized = false, roleVersion = 0, renderVersion = 0;
    let advertisement = null, previewURL = '';
    let formLinks = { borrow_label: 'طلب استعارة كتاب', survey_label: 'استبيان', borrow_url: 'https://docs.google.com/forms/d/e/1FAIpQLScRzI9Mm7GPhPeU8ytnwbeG8zGxC2IeeOXCTRY2B5Rz5s5NBg/viewform?usp=dialog', survey_url: 'https://docs.google.com/forms/d/e/1FAIpQLSdyh0X1SI-ZgqhgAw4hpAyb3MX3IWk0VmIsww9ptcoHSH0MqQ/viewform?usp=dialog' };
    let linksVersion = 0;
    const elt = (tag, text, cls = '') => {
        const el = document.createElement(tag);
        if (text !== undefined) el.textContent = text;
        el.className = cls;
        return el;
    };
    const message = (text, error = false) => {
        let box = $('portal-status');
        if (!box) return;
        box.textContent = text;
        box.classList.toggle('portal-error', error);
    };
    const updatedAt = adminPage ? elt('p', '', 'muted') : null;
    if (updatedAt) {
        updatedAt.id = 'admin-last-update';
        updatedAt.hidden = true;
        updatedAt.style.textAlign = 'center';
        $('portal-status').before(updatedAt);
    }
    function markUpdated() {
        if (!updatedAt || !authorized) return;
        updatedAt.textContent = 'آخر تحديث: ' + new Date().toLocaleString('ar-SA', {
            timeZone: 'Asia/Riyadh', calendar: 'gregory',
            year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit'
        });
        updatedAt.hidden = false;
    }
    const fail = error => message(error.message || 'تعذر تنفيذ العملية. تحققي من الاتصال.', true);
    const run = async query => {
        const { data, error } = await query;
        if (error) throw error;
        return data;
    };
    const action = (text, fn, cls = 'primary-button') => {
        const button = elt('button', text, cls);
        button.type = 'button';
        button.onclick = async () => {
            button.disabled = true;
            try { await fn(); } catch (error) { fail(error); }
            finally { button.disabled = false; }
        };
        return button;
    };
    function safeImage(value) {
        return typeof value === 'string' && (
            /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ||
            /^\.\/?img\//.test(value) || /^img\//.test(value) || /^https:\/\//.test(value)
        ) ? value : '';
    }
    // صور صغيرة داخل قاعدة البيانات؛ لا تحتاج إعداد مخزن صور منفصل.
    async function imageData(file) {
        if (!file) return null;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
            throw new Error('اختاري صورة JPG أو PNG أو WebP.');
        }
        if (file.size > 5 * 1024 * 1024) throw new Error('الحد الأقصى للصورة 5 ميجابايت.');
        const image = new Image();
        const url = URL.createObjectURL(file);
        try {
            await new Promise((resolve, reject) => {
                image.onload = resolve;
                image.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
                image.src = url;
            });
            const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(image.width * scale));
            canvas.height = Math.max(1, Math.round(image.height * scale));
            const context = canvas.getContext('2d');
            context.fillStyle = '#ffffff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            const result = canvas.toDataURL('image/jpeg', 0.8);
            if (result.length > 900000) throw new Error('الصورة كبيرة بعد الضغط؛ اختاري صورة أبسط أو أصغر.');
            return result;
        } finally { URL.revokeObjectURL(url); }
    }
    try {
        if (!window.libraryDb) {
            if (!window.supabase) {
                await new Promise((resolve, reject) => {
                    const sdk = document.createElement('script');
                    sdk.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
                    sdk.onload = resolve;
                    sdk.onerror = () => reject(new Error('تعذر تحميل خدمة الاتصال. حدّثي الصفحة.'));
                    document.head.append(sdk);
                });
            }
            window.libraryDb = window.supabase.createClient(
                'https://mriquvzolemesizhmluj.supabase.co',
                'sb_publishable_WxaWBu4GwZLDKCJ0FChCxA_vtofg4oX'
            );
        }
        db = window.libraryDb;
        await loadFormLinks();
        await checkRole();
        db.auth.onAuthStateChange(() => { setTimeout(checkRole, 0); });
        window.addEventListener('focus', () => loadFormLinks());
        setInterval(() => { if (!document.hidden) loadFormLinks(); }, 30000);
        window.addEventListener('hashchange', () => {
            renderMenu();
            if (adminPage && authorized) renderAdmin().catch(fail);
        });
        if ($('announcement-body')) {
            await publicAdvertisement();
            window.addEventListener('focus', () => publicAdvertisement());
            setInterval(() => { if (!document.hidden) publicAdvertisement(); }, 30000);
        }
    } catch (error) {
        fail(error);
        if ($('announcement-body')) $('announcement-body').textContent = 'تعذر تحميل الإعلان. حدّثي الصفحة بعد التأكد من الاتصال.';
    }
    async function checkRole() {
        const version = ++roleVersion;
        try {
            const { data: { session }, error } = await db.auth.getSession();
            if (error) throw error;
            const membership = session ? await run(db.from('library_admins').select('user_id').eq('user_id', session.user.id).maybeSingle()) : null;
            if (version !== roleVersion) return;
            const previous = authorized;
            authorized = Boolean(membership);
            renderMenu();
            if (adminPage) {
                content.hidden = !authorized;
                if (!authorized) {
                    updatedAt.hidden = true;
                    updatedAt.textContent = '';
                    ++renderVersion;
                    content.replaceChildren();
                    message(session ? 'هذا الحساب غير معتمد كأمينة مكتبة.' : '');
                    showLogin();
                } else if (!previous || !content.childElementCount) {
                    $('admin-login-panel')?.remove();
                    await renderAdmin();
                }
            }
        } catch (error) {
            if (version !== roleVersion) return;
            authorized = false;
            if (updatedAt) updatedAt.hidden = true;
            renderMenu();
            if (content) { content.hidden = true; content.replaceChildren(); }
            fail(error);
        }
    }
    function showLogin() {
        if ($('admin-login-panel')) return;
        const panel = elt('section', undefined, 'panel cloud-login');
        panel.id = 'admin-login-panel';
        panel.innerHTML = `
            <h2>دخول أمينة المكتبة</h2>
            <form id="admin-login-form">
                <div class="field"><label for="admin-username">اسم المستخدم:</label>
                <input id="admin-username" type="text" autocomplete="username" required></div>
                <div class="field"><label for="admin-password">كلمة المرور:</label>
                <input id="admin-password" type="password" autocomplete="current-password" required></div>
                <button id="admin-login-button" type="submit" class="primary-button">تسجيل الدخول</button>
                <p id="admin-login-message" class="muted" role="status"></p>
            </form>`;
        content.before(panel);
        if (new URLSearchParams(location.search).has('password_changed')) {
            panel.querySelector('#admin-login-message').textContent = 'تم تغيير كلمة المرور. سجّلي الدخول بكلمة المرور الجديدة.';
            history.replaceState(null, '', 'admin.html');
        }
        panel.querySelector('form').addEventListener('submit', async event => {
            event.preventDefault();
            const button = panel.querySelector('button');
            const status = panel.querySelector('#admin-login-message');
            button.disabled = true;
            status.textContent = 'جارٍ تسجيل الدخول…';
            try {
                const { data, error } = await db.functions.invoke('library-login', {
                    body: {
                        username: panel.querySelector('#admin-username').value.trim(),
                        password: panel.querySelector('#admin-password').value
                    }
                });
                if (error) throw error;
                if (!data?.access_token || !data?.refresh_token) throw new Error('تعذر تسجيل الدخول');
                const { error: sessionError } = await db.auth.setSession({
                    access_token: data.access_token, refresh_token: data.refresh_token
                });
                if (sessionError) throw sessionError;
                panel.querySelector('#admin-password').value = '';
                status.textContent = '';
                await checkRole();
            } catch (error) {
                let reason = 'تعذر الاتصال بخدمة الدخول. تحققي من الإنترنت وحاولي مجددًا.';
                let code = '';
                if (error?.context && typeof error.context.json === 'function') {
                    try {
                        const response = await error.context.json();
                        reason = response.error || response.message || reason;
                        code = error.context.status ? ' (HTTP ' + error.context.status + ')' : '';
                    } catch {}
                } else if (error?.message && error.name !== 'FunctionsFetchError') {
                    reason = error.message;
                }
                status.textContent = reason + code;
            } finally { button.disabled = false; }
        });
    }
    function renderMenu() {
        const nav = document.querySelector('#library-sidebar nav');
        if (!nav) return;
        const links = authorized ? [
            ['الإعلانات', 'admin.html#announcements'],
            ['مقتنيات المكتبة', 'admin.html#books'],
            ['إعدادات الروابط', 'admin.html#links'],
            ['إعدادات الحساب', 'admin.html#account'],
        ] : [
            ['الرئيسية', 'home.html']
        ];
        links.push(
            [formLinks.borrow_label, formLinks.borrow_url, 'borrow_url'],
            [formLinks.survey_label, formLinks.survey_url, 'survey_url'],
            ['خدماتي', 'https://links.gc.edu.sa/login.aspx?returnUrl=%2F', 'services_url']
        );
        if (!authorized) links.push(['أمينة المكتبة', 'admin.html']);
        nav.replaceChildren();
        for (const [label, href, formKey] of links) {
            const link = elt('a', label);
            link.href = href;
            if (formKey) {
                link.dataset.formLink = formKey;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
            }
            if (link.href === location.href) link.setAttribute('aria-current', 'page');
            nav.append(link);
        }
        if (authorized) {
            const logout = action('تسجيل الخروج', async () => {
                const { error } = await db.auth.signOut();
                if (error) throw error;
                location.href = 'home.html';
            }, '');
            logout.dataset.logout = '';
            nav.append(logout);
        }
    }
    function validateFormURL(value) {
        const text = String(value || '').trim();
        if (!text || text.length > 2048) throw new Error('أدخلي رابطًا صحيحًا لا يتجاوز 2048 حرفًا.');
        let url;
        try { url = new URL(text); } catch { throw new Error('الرابط غير صحيح. انسخي رابط مشاركة النموذج كاملًا.'); }
        if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
            throw new Error('يجب أن يبدأ رابط النموذج بـ https:// وألا يحتوي على بيانات دخول.');
        }
        return url.href;
    }
    function validateFormLabel(value) {
        const label = String(value ?? '').trim();
        if (!label || Array.from(label).length > 60) {
            throw new Error('اكتبي اسمًا للزر من حرف واحد إلى 60 حرفًا.');
        }
        return label;
    }
    function applyFormLinks(row) {
        const next = {
            borrow_url: validateFormURL(row.borrow_url),
            survey_url: validateFormURL(row.survey_url),
            borrow_label: validateFormLabel(row.borrow_label ?? 'طلب استعارة كتاب'),
            survey_label: validateFormLabel(row.survey_label ?? 'استبيان')
        };
        formLinks = next;
        document.querySelectorAll('[data-form-link]').forEach(link => {
            const key = link.dataset.formLink;
            if (next[key]) {
                link.href = next[key];
                link.textContent = next[key.replace('_url', '_label')];
            }
        });
    }
    async function loadFormLinks() {
        const version = ++linksVersion;
        try {
            const row = await run(db.from('library_portal_links').select('borrow_url,survey_url,borrow_label,survey_label').eq('id', 1).single());
            if (version === linksVersion) applyFormLinks(row);
        } catch {
            // تبقى آخر روابط صالحة عند انقطاع الشبكة أو قبل تشغيل إعداد الجدول.
        }
    }
    async function renderLinkSettings(version) {
        let row;
        try {
            row = await run(db.from('library_portal_links').select('borrow_url,survey_url,borrow_label,survey_label').eq('id', 1).single());
        } catch {
            throw new Error('تعذر تحميل إعدادات الروابط. تأكدي من الاتصال وتشغيل ملف setup-links.sql في Supabase.');
        }
        if (!authorized || version !== renderVersion) return;
        applyFormLinks(row);
        content.innerHTML = `
            <section class="panel">
                <h2>إعدادات الروابط</h2>
                <p class="muted">غيّري اسم كل زر ورابطه. تظهر الأسماء الجديدة في قائمة الزائر وأمينة المكتبة.</p>
                <form id="form-links-editor">
                    <div class="field">
                        <label for="borrow-form-label">اسم الزر:</label>
                        <input id="borrow-form-label" type="text" maxlength="60" required>
                    </div>
                    <div class="field">
                        <label for="borrow-form-url">الرابط:</label>
                        <input id="borrow-form-url" type="url" dir="ltr" maxlength="2048" autocomplete="off" required>
                    </div>
                    <div class="field">
                        <label for="survey-form-label">اسم الزر:</label>
                        <input id="survey-form-label" type="text" maxlength="60" required>
                    </div>
                    <div class="field">
                        <label for="survey-form-url">الرابط:</label>
                        <input id="survey-form-url" type="url" dir="ltr" maxlength="2048" autocomplete="off" required>
                    </div>
                    <p class="muted">استخدمي رابط المشاركة المخصص لتعبئة النموذج. تعديل أسئلة النموذج يتم من حساب مالك النموذج في Google Forms.</p>
                    <button type="submit" class="primary-button">حفظ الأسماء والروابط</button>
                    <p id="form-links-status" role="status" class="muted"></p>
                </form>
            </section>`;
        $('borrow-form-label').value = formLinks.borrow_label;
        $('survey-form-label').value = formLinks.survey_label;
        $('borrow-form-url').value = formLinks.borrow_url;
        $('survey-form-url').value = formLinks.survey_url;
        const form = $('form-links-editor');
        form.addEventListener('submit', async event => {
            event.preventDefault();
            const button = form.querySelector('button');
            const status = form.querySelector('#form-links-status');
            button.disabled = true;
            status.textContent = 'جارٍ حفظ الأسماء والروابط…';
            status.classList.remove('portal-error');
            try {
                const values = {
                    borrow_url: validateFormURL(form.querySelector('#borrow-form-url').value),
                    survey_url: validateFormURL(form.querySelector('#survey-form-url').value),
                    borrow_label: validateFormLabel(form.querySelector('#borrow-form-label').value),
                    survey_label: validateFormLabel(form.querySelector('#survey-form-label').value)
                };
                ++linksVersion;
                const saved = await run(db.from('library_portal_links').update(values).eq('id', 1).select('borrow_url,survey_url,borrow_label,survey_label').single());
                ++linksVersion;
                applyFormLinks(saved);
                if (authorized && version === renderVersion) {
                    status.textContent = 'تم حفظ الأسماء والروابط بنجاح. تستخدمها الزيارات الجديدة، وتتحدث الصفحات المفتوحة خلال 30 ثانية.';
                    markUpdated();
                }
            } catch (error) {
                status.textContent = error.message || 'تعذر حفظ الأسماء والروابط. حاولي مرة أخرى.';
                status.classList.add('portal-error');
            } finally { button.disabled = false; }
        });
    }
    async function publicAdvertisement() {
        try {
            const row = await run(db.from('library_portal_advertisement').select('*').eq('id', 1).eq('published', true).maybeSingle());
            const title = $('announcement-title');
            const image = $('announcement-image');
            title.textContent = row?.title || '';
            title.hidden = !row?.title;
            image.src = safeImage(row?.image) || '';
            image.hidden = !safeImage(row?.image);
            image.alt = row?.title || 'إعلان المكتبة';
            $('announcement-body').textContent = row ? row.body : 'لا توجد إعلانات منشورة حاليًا.';
        } catch {
            $('announcement-title').hidden = true;
            $('announcement-image').hidden = true;
            $('announcement-body').textContent = 'تعذر تحميل الإعلان. تحققي من الاتصال وإعداد قاعدة البيانات.';
        }
    }
    async function accountRequest(body) {
        const { data, error } = await db.functions.invoke('library-login', { body });
        if (error) {
            let text = 'تعذر تنفيذ العملية. تحققي من الاتصال وتحديث دالة library-login.';
            try { const result = await error.context?.json(); if (result?.error) text = result.error; } catch {}
            throw new Error(text);
        }
        if (data?.error) throw new Error(data.error);
        return data;
    }
    async function renderAccount(version) {
        const account = await accountRequest({ action: 'get_account' });
        if (!authorized || version !== renderVersion) return;
        if (typeof account?.username !== 'string') throw new Error('حدّثي دالة library-login أولًا.');
        content.innerHTML = `
            <section class="panel">
                <h2>إعدادات الحساب</h2>
                <form id="account-username-form">
                    <h3>تغيير اسم المستخدم</h3>
                    <div class="field"><label for="account-username">اسم المستخدم:</label>
                    <input id="account-username" dir="ltr" autocomplete="username" minlength="3" maxlength="40" pattern="[A-Za-z0-9_.\\-]{3,40}" required></div>
                    <p class="muted">من 3 إلى 40 حرفًا إنجليزيًا أو رقمًا. يمكن استخدام النقطة والشرطة والشرطة السفلية.</p>
                    <div class="field"><label for="username-current-password">كلمة المرور الحالية:</label>
                    <input id="username-current-password" type="password" autocomplete="current-password" required></div>
                    <button type="submit" class="primary-button">حفظ اسم المستخدم</button>
                    <p class="account-status muted" role="status"></p>
                </form>
            </section>
            <section class="panel">
                <form id="account-password-form">
                    <h3>تغيير كلمة المرور</h3>
                    <div class="field"><label for="account-current-password">كلمة المرور الحالية:</label>
                    <input id="account-current-password" type="password" autocomplete="current-password" required></div>
                    <div class="field"><label for="account-new-password">كلمة المرور الجديدة:</label>
                    <input id="account-new-password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></div>
                    <div class="field"><label for="account-confirm-password">تأكيد كلمة المرور الجديدة:</label>
                    <input id="account-confirm-password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></div>
                    <p class="muted">استخدمي 12 حرفًا على الأقل. بعد الحفظ ستسجّلين الدخول بكلمة المرور الجديدة.</p>
                    <button type="submit" class="primary-button">حفظ كلمة المرور</button>
                    <p class="account-status muted" role="status"></p>
                </form>
            </section>`;
        $('account-username').value = account.username;
        for (const [id, action] of [['account-username-form', 'update_username'], ['account-password-form', 'update_password']]) {
            const form = $(id);
            form.addEventListener('submit', async event => {
                event.preventDefault();
                const button = form.querySelector('button');
                const status = form.querySelector('.account-status');
                button.disabled = true;
                status.textContent = 'جارٍ الحفظ…';
                status.classList.remove('portal-error');
                try {
                    let body;
                    if (action === 'update_username') {
                        const username = form.querySelector('#account-username').value.trim();
                        if (!/^[A-Za-z0-9_.-]{3,40}$/.test(username)) throw new Error('راجعي صيغة اسم المستخدم.');
                        body = { action, new_username: username, current_password: form.querySelector('#username-current-password').value };
                    } else {
                        const password = form.querySelector('#account-new-password').value;
                        if (password !== form.querySelector('#account-confirm-password').value) throw new Error('كلمتا المرور الجديدتان غير متطابقتين.');
                        body = { action, new_password: password, current_password: form.querySelector('#account-current-password').value };
                    }
                    const result = await accountRequest(body);
                    if (!result?.success) throw new Error('لم يتم تأكيد الحفظ. حدّثي دالة library-login.');
                    form.querySelectorAll('input[type="password"]').forEach(input => { input.value = ''; });
                    if (action === 'update_password') {
                        await db.auth.signOut({ scope: 'local' });
                        location.replace('admin.html?password_changed=1');
                    } else {
                        status.textContent = 'تم حفظ اسم المستخدم. استخدمي الاسم الجديد عند تسجيل الدخول القادم.';
                        markUpdated();
                    }
                } catch (error) {
                    status.textContent = error.message || 'تعذر الحفظ.';
                    status.classList.add('portal-error');
                } finally { button.disabled = false; }
            });
        }
    }
    async function renderAdmin() {
        const version = ++renderVersion;
        content.replaceChildren();
        message('جارٍ التحميل…');
        const page = location.hash.slice(1) || 'announcements';
        if (page === 'account') await renderAccount(version);
        else if (page === 'links') await renderLinkSettings(version);
        else if (page === 'books') await renderBooks(version);
        else await renderAdvertisement(version);
        if (version === renderVersion && authorized) {
            message('');
            markUpdated();
        }
    }
    async function renderAdvertisement(version) {
        const row = await run(db.from('library_portal_advertisement').select('*').eq('id', 1).maybeSingle());
        if (!authorized || version !== renderVersion) return;
        advertisement = row || { title: '', body: '', image: '', published: false };
        content.innerHTML = `
            <section class="panel">
                <h2>الإعلانات</h2>
                <p id="ad-state" class="badge"></p>
                <article id="ad-preview"></article>
                <div class="portal-actions"><button id="ad-edit" type="button" class="primary-button">تعديل الإعلان</button></div>
                <form id="ad-form" class="portal-editor" hidden>
                    <div class="field"><label for="ad-title">عنوان الإعلان:</label><input id="ad-title" maxlength="160"></div>
                    <div class="field"><label for="ad-body">نص الإعلان:</label><textarea id="ad-body" rows="6" maxlength="5000"></textarea></div>
                    <div class="field"><label for="ad-file">صورة الإعلان (اختيارية):</label><input id="ad-file" type="file" accept="image/jpeg,image/png,image/webp"></div>
                    <label class="portal-check"><input id="ad-remove-image" type="checkbox">إزالة الصورة الحالية</label>
                    <label class="portal-check"><input id="ad-published" type="checkbox">نشر الإعلان للزوار</label>
                    <p class="muted">يمكن نشر صورة فقط أو نص فقط. إلغاء النشر يحفظ الإعلان كمسودة.</p>
                    <div class="portal-actions">
                        <button type="button" id="ad-preview-button" class="back-button">معاينة التعديلات</button>
                        <button type="submit" class="primary-button">حفظ الإعلان</button>
                        <button type="button" id="ad-cancel" class="back-button">إلغاء</button>
                    </div>
                </form>
            </section>`;
        const draw = (ad, draft = false) => {
            const box = $('ad-preview');
            box.replaceChildren();
            $('ad-state').textContent = draft ? 'معاينة غير محفوظة' : ad.published ? 'الإعلان منشور' : 'الإعلان مخفي عن الزوار';
            if (ad.title) box.append(elt('h3', ad.title));
            if (safeImage(ad.image)) {
                const image = elt('img', undefined, 'portal-preview');
                image.src = ad.image;
                image.alt = ad.title || 'إعلان المكتبة';
                box.append(image);
            }
            box.append(elt('p', ad.body || (!ad.image ? 'أضيفي نصًا أو صورة للإعلان.' : ''), 'portal-text'));
        };
        const reset = () => {
            $('ad-title').value = advertisement.title;
            $('ad-body').value = advertisement.body;
            $('ad-file').value = '';
            $('ad-remove-image').checked = false;
            $('ad-published').checked = advertisement.published;
            draw(advertisement);
        };
        reset();
        $('ad-edit').textContent = row ? 'تعديل الإعلان' : 'إضافة إعلان';
        $('ad-edit').onclick = () => { $('ad-form').hidden = false; $('ad-title').focus(); };
        $('ad-cancel').onclick = () => { reset(); $('ad-form').hidden = true; };
        const values = async () => ({
            id: 1,
            title: $('ad-title').value.trim(),
            body: $('ad-body').value.trim(),
            image: await imageData($('ad-file').files[0]) ?? ($('ad-remove-image').checked ? '' : advertisement.image),
            published: $('ad-published').checked
        });
        $('ad-preview-button').onclick = async () => {
            try { draw(await values(), true); } catch (error) { fail(error); }
        };
        $('ad-form').onsubmit = async event => {
            event.preventDefault();
            const form = event.currentTarget;
            const buttons = [...form.querySelectorAll('button')];
            buttons.forEach(button => button.disabled = true);
            try {
                const value = await values();
                if (value.published && !value.title && !value.body && !value.image) throw new Error('أضيفي نصًا أو صورة قبل النشر.');
                const saved = await run(db.from('library_portal_advertisement').upsert(value).select().single());
                advertisement = saved;
                markUpdated();
                reset();
                form.hidden = true;
                $('ad-edit').textContent = 'تعديل الإعلان';
                message('تم حفظ الإعلان. يظهر المنشور في الصفحة الرئيسية.');
            } catch (error) { fail(error); }
            finally { buttons.forEach(button => button.disabled = false); }
        };
    }
    let excelLibraryPromise;
    function loadExcelLibrary() {
        if (window.XLSX) return Promise.resolve(window.XLSX);
        if (!excelLibraryPromise) excelLibraryPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
            script.onload = () => window.XLSX ? resolve(window.XLSX) : reject(new Error('تعذر تحميل قارئ إكسل.'));
            script.onerror = () => { script.remove(); excelLibraryPromise = null; reject(new Error('تعذر تحميل قارئ إكسل. تحققي من الإنترنت ثم حاولي مجددًا.')); };
            document.head.append(script);
        });
        return excelLibraryPromise;
    }
    const importFields = [
        ['title','اسم الكتاب',['اسم الكتاب','عنوان الكتاب','title','book title']],
        ['author','المؤلف',['المؤلف','اسم المؤلف','author']],
        ['classification','التصنيف',['التصنيف','تصنيف','classification','التصنيف والقسم']],
        ['category','القسم',['القسم','التخصص','category','department','التصنيف والقسم']],
        ['serial_number','الرقم التسلسلي',['الرقم التسلسلي','رقم الكتاب','serial number','serial_number','isbn']],
        ['total_copies','عدد النسخ',['عدد النسخ','النسخ','إجمالي النسخ','total_copies','copies']]
    ];
    const normalizeImport = value => String(value ?? '').trim().toLowerCase().replace(/[أإآ]/g,'ا').replace(/[\u064b-\u065f\u0640]/g,'').replace(/\s+/g,' ');
    function importCategory(value) {
        const names = {
            'التمريض':['تمريض','nursing'], 'الطوارئ':['طوارئ','emergency'],
            'التحضيري':['تحضيري','السنة التحضيرية','preparatory'],
            'اللغة الإنجليزية':['إنجليزي','انجليزي','الانجليزية','english'],
            'التدريب الميداني':['ميداني','تدريب ميداني','field training'],
            'مشاريع التخرج':['مشروع تخرج','مشاريع تخرج','graduation projects']
        };
        return categories.find(name => [name,...names[name]].some(alias => normalizeImport(alias) === normalizeImport(value))) || '';
    }
    function prepareImportRows(sheet, mapping, defaultCategory, existing, XLSX) {
        const range = XLSX.utils.decode_range(sheet['!fullref'] || sheet['!ref'] || 'A1');
        if (range.e.r > 1000 || range.e.c > 199) throw new Error('الحد الأقصى 1000 كتاب و200 عمود. اجعلي العناوين في الصف الأول واحذفي الصفوف الزائدة.');
        const table = XLSX.utils.sheet_to_json(sheet,{header:1,raw:false,defval:'',blankrows:true});
        const rows=[], errors=[], seen=new Set();
        const existingSerials=new Set(existing.map(book => String(book.serial_number || '').trim().toLowerCase()).filter(Boolean));
        for (let i=1;i<table.length;i++) {
            if (!table[i].some(value => String(value).trim())) continue;
            const data={}, issues=[];
            for (const [key,label] of importFields) {
                const col=Number(mapping[key]);
                const cell=col>=0 ? sheet[XLSX.utils.encode_cell({r:i,c:col})] : null;
                data[key]=col>=0 ? String(table[i][col] ?? '').trim() : '';
                if (cell?.f || cell?.t==='e') issues.push(label+': استخدمي قيمة ثابتة بدل المعادلة أو الخطأ');
                if (key==='serial_number' && cell?.t==='n' && Math.abs(cell.v)>=1e15) issues.push('الرقم التسلسلي طويل؛ خزنيه كنص في إكسل للحفاظ على أرقامه');
            }
            if (!data.title || Array.from(data.title).length>300) issues.push('اسم الكتاب مطلوب وبحد أقصى 300 حرف');
            if (Array.from(data.author).length>300 || Array.from(data.classification).length>100) issues.push('المؤلف أو التصنيف أطول من الحد المسموح');
            if (!data.serial_number || Array.from(data.serial_number).length>100) issues.push('الرقم التسلسلي مطلوب وبحد أقصى 100 حرف');
            const serial=data.serial_number.toLowerCase();
            if (seen.has(serial)) issues.push('رقم تسلسلي مكرر داخل الملف');
            seen.add(serial);
            data.category=importCategory(data.category || defaultCategory);
            if (!data.category) issues.push('القسم غير معروف؛ اختاري أحد أقسام المكتبة الستة');
            const copies=data.total_copies.replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
            if (!/^\d{1,6}$/.test(copies) || Number(copies)>100000) issues.push('عدد النسخ يجب أن يكون عددًا صحيحًا من 0 إلى 100000');
            data.total_copies=Number(copies);
            const duplicate=existingSerials.has(serial);
            rows.push({data,rowNumber:i+1,duplicate,issues});
            if (issues.length) errors.push('الصف '+(i+1)+': '+issues.join('، '));
        }
        if (!rows.length) throw new Error('ورقة العمل لا تحتوي على كتب. الصف الأول للعناوين والصفوف التالية للكتب.');
        return {rows,errors};
    }
    function openBookImport(books, version) {
        $('book-import-panel')?.remove();
        const panel=elt('section',undefined,'panel'); panel.id='book-import-panel';
        panel.innerHTML=`<h2>استيراد الكتب من إكسل</h2>
            <p>اختاري ملف الأستاذة من جهازك. لا تُضاف الكتب إلا بعد المعاينة وتأكيد الاستيراد.</p>
            <p class="muted">الحد الأقصى 1000 كتاب في الملف و5 ميجابايت. الصف الأول للعناوين. الرقم التسلسلي يميز الكتاب، والنسخ هي إجمالي نسخه. احفظي الأرقام التسلسلية كنص للحفاظ على الأصفار في بدايتها.</p>
            <div class="portal-actions"><button id="import-close" class="back-button" type="button">إغلاق</button></div>
            <div class="field"><label for="import-file">ملف إكسل:</label><input id="import-file" type="file" accept=".xlsx,.xls"></div>
            <div id="import-options" hidden>
                <div class="field"><label for="import-sheet">ورقة العمل:</label><select id="import-sheet"></select></div>
                <p>طابقي الأعمدة مع بيانات الكتب. المؤلف والتصنيف اختياريان. إذا كان التصنيف والقسم في عمود واحد، يمكنك اختياره للتصنيف وتحديد القسم أدناه.</p>
                <div id="import-mappings" class="portal-grid"></div>
                <div class="field"><label for="import-default-category">القسم عند غياب عمود القسم أو فراغ الخانة:</label><select id="import-default-category"><option value="">اختاري القسم</option></select></div>
                <button id="import-preview" type="button" class="primary-button">معاينة الكتب</button>
            </div><p id="import-status" role="status" aria-live="polite"></p>
            <div id="import-preview-area"></div>
            <button id="import-confirm" type="button" class="primary-button" hidden>تأكيد الاستيراد</button>`;
        $('admin-categories').closest('section').after(panel);
        panel.scrollIntoView({behavior:'smooth',block:'start'});
        let workbook=null, XLSX=null, prepared=null, readVersion=0, busy=false;
        const query=id=>panel.querySelector('#'+id);
        const status=(text,error=false)=>{query('import-status').textContent=text;query('import-status').classList.toggle('portal-error',error);};
        const current=()=>panel.isConnected && authorized && version===renderVersion;
        const reset=()=>{prepared=null;query('import-confirm').hidden=true;query('import-preview-area').replaceChildren();};
        const drawMappings=()=>{
            reset();
            const sheet=workbook.Sheets[query('import-sheet').value];
            const range=XLSX.utils.decode_range(sheet['!ref'] || 'A1');
            if (range.e.c>199) throw new Error('عدد أعمدة الملف كبير. الحد الأقصى 200 عمود.');
            const box=query('import-mappings');box.replaceChildren();
            for (const [key,label,aliases] of importFields) {
                const field=elt('div',undefined,'field'), select=elt('select'), lab=elt('label',label);
                select.id='import-map-'+key;lab.htmlFor=select.id;
                const blank=elt('option','غير موجود');blank.value='-1';select.append(blank);
                for(let col=0;col<=range.e.c;col++) {
                    const header=String(sheet[XLSX.utils.encode_cell({r:0,c:col})]?.v || '').trim();
                    const option=elt('option',XLSX.utils.encode_col(col)+' — '+(header || 'بدون عنوان'));option.value=col;
                    select.append(option);
                    if(aliases.some(alias=>normalizeImport(alias)===normalizeImport(header))) select.value=String(col);
                }
                select.onchange=reset;field.append(lab,select);box.append(field);
            }
        };
        for(const name of categories){const opt=elt('option',name);opt.value=name;query('import-default-category').append(opt);}
        query('import-default-category').onchange=reset;
        query('import-close').onclick=()=>{if(!busy){++readVersion;panel.remove();}};
        query('import-sheet').onchange=()=>{try{drawMappings();status('راجعي مطابقة الأعمدة ثم اضغطي معاينة الكتب.');}catch(e){status(e.message,true);}};
        query('import-file').onchange=async()=>{
            const mine=++readVersion;reset();query('import-options').hidden=true;workbook=null;
            const file=query('import-file').files[0];if(!file)return;
            try {
                if(!/\.(xlsx|xls)$/i.test(file.name) || file.size>5*1024*1024) throw new Error('اختاري ملف XLSX أو XLS بحجم لا يتجاوز 5 ميجابايت.');
                status('جارٍ قراءة الملف…');XLSX=await loadExcelLibrary();
                const bytes=await file.arrayBuffer();if(!current() || mine!==readVersion)return;
                workbook=XLSX.read(bytes,{type:'array',sheetRows:1002,cellFormula:true});
                const selector=query('import-sheet');selector.replaceChildren();
                for(const name of workbook.SheetNames){const option=elt('option',name);option.value=name;selector.append(option);}
                if(!workbook.SheetNames.length)throw new Error('لا توجد أوراق عمل في الملف.');
                drawMappings();query('import-options').hidden=false;status('راجعي مطابقة الأعمدة ثم اضغطي معاينة الكتب.');
            }catch(e){if(current() && mine===readVersion) status('تعذر قراءة الملف: '+e.message,true);}
        };
        query('import-preview').onclick=()=>{
            reset();try {
                const mapping=Object.fromEntries(importFields.map(([key])=>[key,query('import-map-'+key).value]));
                for(const key of ['title','serial_number','total_copies'])if(mapping[key]==='-1')throw new Error('اختاري أعمدة اسم الكتاب والرقم التسلسلي وعدد النسخ.');
                prepared=prepareImportRows(workbook.Sheets[query('import-sheet').value],mapping,query('import-default-category').value,books,XLSX);
                const area=query('import-preview-area'), wrap=elt('div');wrap.style.cssText='overflow:auto;max-height:440px;margin:20px 0';
                const table=elt('table');table.style.cssText='width:100%;border-collapse:collapse;text-align:right;min-width:850px';
                const head=elt('tr');for(const text of ['الصف',...importFields.map(f=>f[1]),'الحالة'])head.append(elt('th',text));table.append(head);
                for(const item of prepared.rows){const tr=elt('tr');for(const text of [item.rowNumber,...importFields.map(([key])=>item.data[key]),item.issues.join('، ') || (item.duplicate?'موجود — سيتم تجاوزه':'جاهز للإضافة')]){const td=elt('td',String(text));td.style.cssText='padding:10px;border-bottom:1px solid #dce5ec;overflow-wrap:anywhere';tr.append(td);}table.append(tr);}
                wrap.append(table);area.append(wrap);
                const skipped=prepared.rows.filter(r=>r.duplicate).length;
                if(prepared.errors.length)status('يوجد '+prepared.errors.length+' صف به أخطاء. صححي الملف ثم اختاريه مجددًا؛ لم يُحفظ أي كتاب.',true);
                else {status('عدد الكتب: '+prepared.rows.length+' — جديد: '+(prepared.rows.length-skipped)+' — موجود وسيتم تجاوزه: '+skipped+'. لن تتغير بيانات الكتب الموجودة أو أعداد نسخها.');query('import-confirm').hidden=prepared.rows.length===skipped;}
            }catch(e){prepared=null;status(e.message,true);}
        };
        query('import-confirm').onclick=async()=>{
            if(busy || !prepared || prepared.errors.length || !current())return;
            busy=true;const controls=[...panel.querySelectorAll('button,input,select')];controls.forEach(c=>c.disabled=true);
            status('جارٍ حفظ الكتب…');
            try {
                const result=await run(db.rpc('library_portal_import_books',{p_books:prepared.rows.map(r=>r.data)}));
                if(!current())return;
                await renderAdmin();message('اكتمل الاستيراد: أُضيف '+result.added+' كتاب، وتم تجاوز '+result.skipped+' كتاب موجود.');
            }catch(e){if(current()) status('تعذر تأكيد الاستيراد: '+(e.message || 'تحققي من الاتصال')+' — يمكنك إعادة المحاولة؛ الرقم التسلسلي يمنع تكرار الكتب.',true);}
            finally{busy=false;controls.forEach(c=>c.disabled=false);}
        };
    }

    async function renderBooks(version) {
        const books = [];
        for (let offset=0;;offset+=500) {
            const page=await run(db.from('library_books').select('*').order('id').range(offset,offset+499));
            books.push(...page);
            if(page.length<500)break;
        }
        if (!authorized || version !== renderVersion) return;
        content.innerHTML = '<section class="panel"><h2>مقتنيات المكتبة</h2><div id="admin-import-actions" class="portal-actions"></div><div id="admin-categories" class="portal-grid"></div></section><section id="admin-books" class="panel" hidden></section>';
        $('admin-import-actions').append(action('استيراد من إكسل', () => openBookImport(books, version)));
        const normalizedCategory = book => categories.find(cat => book.category === cat) || 'غير مصنف';
        const groups = [...categories];
        if (books.some(book => normalizedCategory(book) === 'غير مصنف')) groups.push('غير مصنف');
        const open = category => {
            const box = $('admin-books');
            box.hidden = false;
            box.replaceChildren(elt('h2', category));
            const actions = elt('div', undefined, 'portal-actions');
            actions.append(action('إضافة كتاب', () => editBook(null, category, box)));
            box.append(actions);
            const grid = elt('div', undefined, 'portal-grid');
            for (const book of books.filter(book => normalizedCategory(book) === category)) {
                const card = elt('article', undefined, 'portal-item');
                if (safeImage(book.image)) {
                    const image = elt('img'); image.src = book.image; image.alt = book.title; card.append(image);
                }
                card.append(elt('h3', book.title), elt('p', `إجمالي النسخ: ${book.total_copies} — المتاح: ${book.available_copies}`));
                for (const [label,key] of [['المؤلف','author'],['التصنيف','classification'],['الرقم التسلسلي','serial_number']]) if(book[key]) card.append(elt('p',label+': '+book[key]));
                card.append(action('تعديل الكتاب', () => editBook(book, category, box), 'back-button'));
                card.append(action('حذف الكتاب', async () => {
                    if (!authorized || version !== renderVersion) return;
                    if (!window.confirm('هل تريدين حذف كتاب «' + book.title + '» نهائيًا من المكتبة؟')) return;
                    await run(db.rpc('library_portal_delete_book', { p_id: book.id }));
                    await renderAdmin();
                    message('تم حذف الكتاب من مقتنيات المكتبة.');
                }, 'danger-button'));
                grid.append(card);
            }
            if (!grid.childElementCount) grid.append(elt('p', 'لا توجد كتب في هذا القسم.'));
            box.append(grid);
        };
        for (const category of groups) {
            const count = books.filter(book => normalizedCategory(book) === category).length;
            $('admin-categories').append(action(`${category} (${count})`, () => open(category), 'category-card'));
        }
    }
    function editBook(book, category, box) {
        box.replaceChildren(elt('h2', book ? 'تعديل الكتاب' : 'إضافة كتاب'));
        const form = elt('form');
        form.innerHTML = `
            <div class="field"><label for="edit-book-title">اسم الكتاب:</label><input id="edit-book-title" required maxlength="300"></div>
            <div class="field"><label for="edit-book-author">المؤلف:</label><input id="edit-book-author" maxlength="300"></div>
            <div class="field"><label for="edit-book-classification">التصنيف:</label><input id="edit-book-classification" maxlength="100"></div>
            <div class="field"><label for="edit-book-serial">الرقم التسلسلي:</label><input id="edit-book-serial" maxlength="100"></div>
            <div class="field"><label for="edit-book-category">القسم:</label><select id="edit-book-category" required></select></div>
            <div class="field"><label for="edit-book-copies">إجمالي النسخ:</label><input id="edit-book-copies" type="number" min="0" max="100000" step="1" required></div>
            <p class="muted">العدد هو إجمالي النسخ، ويشمل النسخ المستعارة وقيد القراءة.</p>
            <div class="field"><label for="edit-book-file">صورة الغلاف (اختيارية):</label><input id="edit-book-file" type="file" accept="image/jpeg,image/png,image/webp"></div>
            <label class="portal-check"><input id="edit-book-remove" type="checkbox">إزالة الغلاف الحالي</label>
            <div class="portal-actions"><button type="submit" class="primary-button">حفظ الكتاب</button><button type="button" id="book-cancel" class="back-button">إلغاء</button></div>`;
        box.append(form);
        const allCategories = [...categories];
        if (book?.category && !allCategories.includes(book.category)) allCategories.push(book.category);
        for (const name of allCategories) {
            const option = elt('option', name); option.value = name; $('edit-book-category').append(option);
        }
        $('edit-book-author').value=book?.author || '';
        $('edit-book-classification').value=book?.classification || '';
        $('edit-book-serial').value=book?.serial_number || '';
        $('edit-book-title').value = book?.title || '';
        $('edit-book-category').value = book?.category || (categories.includes(category) ? category : categories[0]);
        $('edit-book-copies').value = book?.total_copies ?? 1;
        $('edit-book-title').focus();
        $('book-cancel').onclick = () => renderAdmin().catch(fail);
        form.onsubmit = async event => {
            event.preventDefault();
            const button = form.querySelector('[type="submit"]'); button.disabled = true;
            try {
                const image = await imageData($('edit-book-file').files[0]) ?? ($('edit-book-remove').checked ? '' : book?.image || '');
                await run(db.rpc('library_portal_save_book_details', {
                    p_id: book?.id ?? null,
                    p_title: $('edit-book-title').value.trim(),
                    p_category: $('edit-book-category').value,
                    p_total: Number($('edit-book-copies').value),
                    p_author: $('edit-book-author').value.trim(),
                    p_classification: $('edit-book-classification').value.trim(),
                    p_serial_number: $('edit-book-serial').value.trim(),
                    p_image: image
                }));
                await renderAdmin();
                message('تم حفظ الكتاب. ستظهر بياناته في مقتنيات المكتبة.');
            } catch (error) { fail(error); }
            finally { button.disabled = false; }
        };
    }
})();