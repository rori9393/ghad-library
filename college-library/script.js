'use strict';

(() => {
    const $ = id => document.getElementById(id);

    function node(tag, className = '', text = '') {
        const item = document.createElement(tag);
        item.className = className;
        item.textContent = String(text);
        return item;
    }

    function showError(error) {
        alert(error?.message || 'تعذر تنفيذ العملية. تحققي من الاتصال.');
    }

    if (!window.supabase) {
        alert('تعذر تحميل خدمة الاتصال. تحققي من الإنترنت ثم حدّثي الصفحة.');
        return;
    }

    const db = window.supabase.createClient(
        'https://mriquvzolemesizhmluj.supabase.co',
        'sb_publishable_WxaWBu4GwZLDKCJ0FChCxA_vtofg4oX'
    );

    window.libraryDb = db;

    let books = [];
    let loadingBooks = false;
    let renderGallery = () => {};
    function normalize(value) {
        return String(value ?? '')
            .toLowerCase()
            .replace(/[أإآٱ]/g, 'ا')
            .replace(/ى/g, 'ي')
            .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
            .trim();
    }

    async function loadBooks() {
        if (loadingBooks || !document.getElementById('books-grid')) return;
        loadingBooks = true;
        try {
            const all=[];
            for(let offset=0;;offset+=500){
                const {data,error}=await db.from('library_books').select('*').order('id').range(offset,offset+499);
                if(error)throw error;
                all.push(...data);
                if(data.length<500)break;
            }
            books=all;
            renderGallery();
            document.getElementById('books-load-error')?.remove();
        } catch (error) {
            if (!document.getElementById('books-load-error')) {
                const warning = node('p', 'muted', 'تعذر تحديث الكتب. تحققي من الاتصال بالإنترنت.');
                warning.id = 'books-load-error';
                warning.setAttribute('role', 'status');
                document.querySelector('.book-stats')?.before(warning);
            }
        } finally { loadingBooks = false; }
    }
    function initializeGallery() {
        const categoryGrid = $('category-grid');
        const booksSection = $('category-books-section');
        const searchInput = $('book-search');
        const grid = $('books-grid');
        const categoryDefinitions = [
            { name: 'التمريض', keys: ['التمريض', 'nursing', 'نيرسنق'], icon: '✚' },
            { name: 'الطوارئ', keys: ['الطوارئ', 'الاسعافات', 'emergency', 'emt'], icon: '＋' },
            { name: 'التحضيري', keys: ['التحضيري', 'السنة التحضيرية', 'preparatory', 'foundation'], icon: '⌁' },
            { name: 'اللغة الإنجليزية', keys: ['اللغة الإنجليزية', 'الانجليزية', 'english', 'لغة'], icon: 'A' },
            { name: 'التدريب الميداني', keys: ['التدريب الميداني', 'التدريب', 'clinical training', 'field training'], icon: '▤' },
            { name: 'مشاريع التخرج', keys: ['مشاريع التخرج', 'مشروع التخرج', 'graduation project', 'graduation'], icon: '☆' }
        ];
        let selectedCategory = '';

        const sum = key => books.reduce((total, book) => total + Number(book[key] || 0), 0);

        function categoryFor(book) {
            const value = normalize(book.category);
            return categoryDefinitions.find(category =>
                category.keys.some(key => value.includes(normalize(key)))
            )?.name || '';
        }

        function updateStats() {
            $('titles-count').textContent = books.length;
            $('copies-count').textContent = sum('total_copies');
            $('categories-count').textContent = categoryDefinitions.length;
        }

        function renderCategories() {
            categoryGrid.querySelectorAll('[data-category]').forEach(button => {
                const category = categoryDefinitions.find(item => item.name === button.dataset.category);
                const count = books.filter(book => categoryFor(book) === category.name).length;
                let number = button.querySelector('.category-count');
                if (!number) {
                    number = node('small', 'category-count');
                    button.append(number);
                }
                number.textContent = count + (count === 1 ? ' كتاب' : ' كتب');
                button.disabled = false;
            });
        }

        function renderBooks() {
            const query = normalize(searchInput.value);
            const filtered = books.filter(book =>
                categoryFor(book) === selectedCategory &&
                normalize([book.title,book.author,book.classification,book.serial_number].filter(Boolean).join(' ')).includes(query)
            );
            grid.replaceChildren();

            filtered.forEach(book => {
                const card = node('article', 'book-card');
                const stage = node('div', 'book-stage');
                const image = node('img', 'book-photo');
                image.src = book.image || '';
                image.alt = 'غلاف ' + book.title;
                image.loading = 'lazy';
                image.addEventListener('error', () => {
                    stage.replaceChildren(node('span', 'muted', book.title));
                }, { once: true });
                stage.append(image);
                card.append(
                    stage,
                    node('span', 'book-category', book.category || selectedCategory),
                    node('h3', '', book.title)
                );
                for (const [label,key] of [['المؤلف','author'],['التصنيف','classification'],['الرقم التسلسلي','serial_number']]) if(book[key]) card.append(node('p','muted',label+': '+book[key]));
                [
                    ['النسخ المتاحة', book.available_copies],
                    ['إجمالي النسخ', book.total_copies],
                    ['قيد القراءة', book.reading_copies],
                    ['مستعار', book.borrowed_copies]
                ].forEach(([label, value]) => {
                    const line = node('div', 'book-count');
                    line.append(node('span', '', label), node('strong', '', Number(value || 0)));
                    card.append(line);
                });
                grid.append(card);
            });

            $('books-result-count').textContent = filtered.length + ' كتاب';
            $('no-books').hidden = filtered.length > 0;
        }

        function openCategory(name) {
            selectedCategory = name;
            $('selected-category-title').textContent = 'كتب ' + name;
            categoryGrid.closest('.category-section').hidden = true;
            booksSection.hidden = false;
            searchInput.value = '';
            renderBooks();
            booksSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }

        categoryGrid.addEventListener('click', event => {
            const button = event.target.closest('[data-category]');
            if (button) openCategory(button.dataset.category);
        });

        $('back-to-categories').addEventListener('click', () => {
            booksSection.hidden = true;
            categoryGrid.closest('.category-section').hidden = false;
            selectedCategory = '';
            categoryGrid.closest('.category-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });

        searchInput.addEventListener('input', renderBooks);
        renderGallery = () => {
            updateStats();
            renderCategories();
            if (selectedCategory) renderBooks();
        };
        renderGallery();
    }

    // الشعار
    document.querySelectorAll('.college-logo').forEach(logo => {
        function fallback() {
            logo.hidden = true;

            const replacement = logo.parentElement.querySelector(
                '.logo-fallback'
            );

            if (replacement) {
                replacement.hidden = false;
                replacement.textContent = 'مكتبة الغد';
            }
        }

        logo.addEventListener('error', fallback);

        if (logo.complete && !logo.naturalWidth) fallback();
    });

    if ($('books-grid')) initializeGallery();
    const refresh = () => { if (!document.hidden) loadBooks(); };
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    setInterval(refresh, 5000);
    refresh();
})();