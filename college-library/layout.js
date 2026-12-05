'use strict';

(() => {
    const header = document.querySelector('.header-content');
    const main = document.querySelector('main');
    if (!header || !main) return;

    document.body.classList.add('library-layout');
    document.body.classList.remove('library-menu-open');

    const style = document.createElement('style');
    style.textContent = `
        body.library-layout { padding-right: 0; }
        .library-layout .header-content {
            display: flex; flex-direction: row; flex-wrap: nowrap;
            justify-content: space-between; align-items: center;
            min-height: 76px; padding: 12px 26px; gap: 24px;
        }
        .library-layout .brand { order: 1; min-width: 0; flex-shrink: 0; direction: rtl; }
        .library-layout .top-navigation { order: 2; min-width: 0; }
        .top-navigation nav {
            display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
        }
        .top-navigation nav a, .top-navigation nav button {
            display: inline-flex; align-items: center; justify-content: center;
            width: auto; margin: 0; padding: 11px 15px;
            border: 1px solid transparent; border-radius: 10px;
            background: transparent; color: var(--brand-blue-dark);
            text-decoration: none; font: inherit; font-size: 14px;
            font-weight: 700; line-height: 1.6; cursor: pointer;
        }
        .top-navigation nav a:hover, .top-navigation nav button:hover {
            background: var(--blue-soft);
        }
        .top-navigation nav a[aria-current="page"] {
            background: var(--green-soft); color: #35652d;
        }
        .top-navigation nav [data-logout] {
            color: #a02d36; border-color: #eed4d7;
        }
        .top-navigation a:focus-visible,
        .top-navigation button:focus-visible,
        .header-menu-toggle:focus-visible {
            outline: 3px solid var(--brand-green); outline-offset: 3px;
        }
        .library-layout .header-menu-toggle { display: none; }
        .menu-drawer-heading, .menu-backdrop { display: none; }
        .top-navigation[hidden], .menu-backdrop[hidden] { display: none !important; }
        body.library-menu-open { overflow: hidden; }


        body.library-layout #library-contact-footer {
            display: flex !important; position: static; width: 100%;
            box-sizing: border-box; flex-wrap: wrap; align-items: center;
            justify-content: center; gap: 8px 16px; margin: 32px 0 0;
            padding: 22px 16px; border-top: 3px solid var(--brand-green, #008b47);
            background: #f0f6fb; color: var(--brand-blue-dark, #194574);
            text-align: center; font-size: 15px; line-height: 1.8;
        }
        #library-contact-footer a {
            color: var(--brand-blue-dark, #194574); font-weight: 700;
            text-decoration: underline; text-underline-offset: 4px;
            overflow-wrap: anywhere;
        }
        #library-contact-footer a:focus-visible {
            outline: 3px solid var(--brand-green, #008b47); outline-offset: 4px;
        }

        @media (max-width: 1050px) {
            .library-layout .header-content {
                flex-wrap: wrap; min-height: 68px;
                padding: 10px 16px; gap: 12px;
            }
            .library-layout .header-menu-toggle {
                order: 2; display: inline-flex; align-items: center;
                justify-content: center; width: 44px; height: 44px;
                margin: 0; padding: 0; flex-shrink: 0;
                border: 1px solid var(--line-color); border-radius: 10px;
                background: var(--blue-soft); color: var(--brand-blue);
                font-size: 26px; cursor: pointer;
            }
            .library-layout .brand { max-width: calc(100% - 60px); }
            .library-layout .brand p { font-size: 11px; }
            .library-layout .top-navigation {
                position: fixed; inset: 0 auto 0 0; z-index: 10001;
                width: min(310px, 86vw); height: 100%; height: 100dvh;
                box-sizing: border-box; padding: 22px 18px;
                overflow-y: auto; overscroll-behavior: contain;
                background: #fff; box-shadow: 12px 0 36px #102e4b30;
            }
            .menu-drawer-heading {
                display: flex; align-items: center; justify-content: space-between;
                gap: 12px; margin-bottom: 22px; color: var(--brand-blue-dark);
                padding-bottom: 18px; border-bottom: 1px solid var(--line-color);
            }
            .menu-drawer-close {
                width: 44px; height: 44px; padding: 0; margin: 0;
                background: var(--blue-soft); color: var(--brand-blue-dark);
                border: 0; border-radius: 10px; font-size: 28px; cursor: pointer;
            }
            .menu-backdrop {
                display: block; position: fixed; inset: 0; z-index: 10000;
                background: #10283e88;
            }
            .top-navigation nav { display: flex; flex-direction: column; align-items: stretch; gap: 10px; }
            .top-navigation nav a, .top-navigation nav button {
                width: 100%; box-sizing: border-box; padding: 14px;
                text-align: right; justify-content: flex-start;
            }
        }
        @media print {
            .top-navigation, .header-menu-toggle, .menu-backdrop { display: none !important; }
        }
    `;
    document.head.append(style);

    // يحتفظ بالمعرّف الذي يستخدمه portal.js لتغيير روابط الأمينة.
    const navigation = document.createElement('div');
    navigation.id = 'library-sidebar';
    navigation.className = 'top-navigation';
    navigation.innerHTML = `
        <nav aria-label="التنقل الرئيسي">
            <a href="home.html">الرئيسية</a>
            <a data-form-link="borrow_url" href="https://docs.google.com/forms/d/e/1FAIpQLScRzI9Mm7GPhPeU8ytnwbeG8zGxC2IeeOXCTRY2B5Rz5s5NBg/viewform?usp=dialog" target="_blank" rel="noopener noreferrer">طلب استعارة كتاب</a>
            <a data-form-link="survey_url" href="https://docs.google.com/forms/d/e/1FAIpQLSdyh0X1SI-ZgqhgAw4hpAyb3MX3IWk0VmIsww9ptcoHSH0MqQ/viewform?usp=dialog" target="_blank" rel="noopener noreferrer">استبيان</a>
            <a href="https://links.gc.edu.sa/login.aspx?returnUrl=%2F" target="_blank" rel="noopener noreferrer">خدماتي</a>
            <a href="admin.html">أمينة المكتبة</a>
        </nav>
    `;

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'header-menu-toggle';
    toggle.textContent = '☰';
    toggle.setAttribute('aria-label', 'فتح القائمة');
    toggle.setAttribute('aria-controls', navigation.id);
    toggle.setAttribute('aria-expanded', 'false');

    header.prepend(toggle, navigation);
    const brand = header.querySelector('.brand');
    if (brand) brand.href = 'home.html';


    // رابط التواصل يفتح برنامج البريد مع تعبئة المستلِم تلقائيًا.
    if (!document.getElementById('library-contact-footer')) {
        const footer = document.createElement('footer');
        footer.id = 'library-contact-footer';
        footer.dir = 'rtl';
        const label = document.createElement('span');
        label.textContent = 'للتواصل مع أمينة المكتبة';
        const email = document.createElement('a');
        email.href = 'mailto:r@gmail.com';
        email.textContent = 'r@gmail.com';
        email.dir = 'ltr';
        footer.append(label, email);
        main.after(footer);
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'menu-backdrop';
    backdrop.hidden = true;
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.append(backdrop);
    const heading = document.createElement('div');
    heading.className = 'menu-drawer-heading';
    heading.innerHTML = '<strong id="drawer-title">مكتبة الغد</strong><button type="button" class="menu-drawer-close" aria-label="إغلاق القائمة">×</button>';
    navigation.prepend(heading);
    const closeButton = heading.querySelector('button');
    const compact = window.matchMedia('(max-width: 1050px)');
    let open = false;
    const disabledElements = new Map();
    function updateMenu() {
        const modal = compact.matches && open;
        if (compact.matches) document.body.append(navigation);
        else header.prepend(navigation);
        navigation.hidden = compact.matches && !open;
        backdrop.hidden = !modal;
        document.body.classList.toggle('library-menu-open', modal);
        toggle.setAttribute('aria-expanded', String(modal));
        if (modal) {
            navigation.setAttribute('role', 'dialog');
            navigation.setAttribute('aria-modal', 'true');
            navigation.setAttribute('aria-labelledby', 'drawer-title');
            for (const element of document.body.children) {
                if (element === navigation || element === backdrop || ['SCRIPT', 'STYLE'].includes(element.tagName)) continue;
                if (!disabledElements.has(element)) disabledElements.set(element, element.inert);
                element.inert = true;
            }
        } else {
            navigation.removeAttribute('role');
            navigation.removeAttribute('aria-modal');
            navigation.removeAttribute('aria-labelledby');
            for (const [element, previous] of disabledElements) element.inert = previous;
            disabledElements.clear();
        }
    }
    function closeMenu() {
        open = false;
        updateMenu();
        toggle.focus();
    }
    toggle.addEventListener('click', () => {
        open = true;
        updateMenu();
        closeButton.focus();
    });
    closeButton.addEventListener('click', closeMenu);
    backdrop.addEventListener('click', closeMenu);
    navigation.addEventListener('click', event => {
        if (compact.matches && event.target.closest('a, [data-logout]')) closeMenu();
    });
    document.addEventListener('keydown', event => {
        if (!compact.matches || !open) return;
        if (event.key === 'Escape') { event.preventDefault(); closeMenu(); }
        if (event.key === 'Tab') {
            const items = [...navigation.querySelectorAll('a[href], button:not([disabled])')].filter(el => el.getClientRects().length);
            const first = items[0], last = items[items.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }
    });
    compact.addEventListener('change', () => {
        const active = document.activeElement;
        open = false;
        updateMenu();
        if (compact.matches && navigation.contains(active)) toggle.focus();
        if (!compact.matches && (active === toggle || active === closeButton)) navigation.querySelector('a')?.focus();
    });
    updateMenu();

    const portal = document.createElement('script');
    portal.src = 'portal.js';
    document.body.append(portal);
})();