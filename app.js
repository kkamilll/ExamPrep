/**
 * Exam Prep Hub - Core Application Logic
 */

let examData = [];
let activeCategory = 'All';
let activeChips = new Set();
let searchQuery = '';
let currentModalExam = null;
let currentModalFile = null;
let rawFileContent = '';

// Category Labels Mapping
const CATEGORIES = {
  'Kwalifikacja_E14': { label: 'Kwalifikacja E.14', short: 'E.14', badgeClass: 'cat-badge-e14' },
  'Kwalifikacja_EE09': { label: 'Kwalifikacja EE.09', short: 'EE.09', badgeClass: 'cat-badge-ee09' },
  'Cwiczenia_i_Zadania': { label: 'Ćwiczenia i Zadania', short: 'Ćwiczenia', badgeClass: 'cat-badge-cw' }
};

// Concise Exam Details Formatter for Modal
function formatExamDetails(exam) {
  if (!exam) return '<p>Brak danych zadania.</p>';

  const hasPhp = exam.phps && exam.phps.length > 0;
  const hasSql = exam.sqls && exam.sqls.length > 0;
  const hasJs = exam.scripts && exam.scripts.some(s => s.endsWith('.js'));
  const hasHtml = exam.htmls && exam.htmls.length > 0;

  const keyPoints = [];
  if (hasHtml) {
    const htmlFiles = exam.htmls.map(h => `<code>${h.split('/').pop()}</code>`).join(', ');
    keyPoints.push(`<li><strong>🌐 HTML (${htmlFiles}):</strong> Struktura strony, układ bloków i formularze.</li>`);
  }
  if (hasJs) {
    const jsFiles = exam.scripts.filter(s => s.endsWith('.js')).map(s => `<code>${s.split('/').pop()}</code>`).join(', ');
    keyPoints.push(`<li><strong>⚡ JavaScript (${jsFiles}):</strong> Logika obliczeń, walidacja pól i interakcja DOM.</li>`);
  }
  if (hasSql) {
    const sqlFiles = exam.sqls.map(s => `<code>${s.split('/').pop()}</code>`).join(', ');
    keyPoints.push(`<li><strong>💾 Baza SQL (${sqlFiles}):</strong> Tabele, relacje i zapytania filtrujące dane.</li>`);
  }
  if (hasPhp) {
    const phpFiles = exam.phps.map(p => `<code>${p.split('/').pop()}</code>`).join(', ');
    keyPoints.push(`<li><strong>🐘 Backend PHP (${phpFiles}):</strong> Połączenie z bazą przez <code>mysqli</code> i generowanie widoku.</li>`);
  }

  let runHint = '';
  if (hasPhp) {
    const phpFile = exam.mainPhp ? exam.mainPhp.split('/').pop() : 'index.php';
    const folder = exam.folder.split('/').pop();
    runHint = `
      <div class="concise-box">
        <strong>🚀 Jak uruchomić w XAMPP:</strong>
        <p>1. Zaimportuj plik <code>.sql</code> w <code>phpMyAdmin</code>.<br>
        2. Wklej folder do <code>C:\\xampp\\htdocs\\${folder}</code> i otwórz <code>http://localhost/${folder}/${phpFile}</code>.</p>
      </div>
    `;
  } else if (hasHtml) {
    const htmlFile = exam.mainHtml ? exam.mainHtml.split('/').pop() : 'index.html';
    runHint = `
      <div class="concise-box">
        <strong>🚀 Jak uruchomić:</strong>
        <p>Przejdź do zakładki <strong>🌐 Podgląd strony</strong> powyżej albo otwórz plik <code>${htmlFile}</code> w nowej karcie.</p>
      </div>
    `;
  }

  return `
    <div class="concise-explanation">
      <div class="concise-header">
        <h2>${escapeHtml(exam.title || exam.name)}</h2>
        <p class="concise-desc">${escapeHtml(exam.description || 'Zadanie egzaminacyjne z przygotowania zawodowego.')}</p>
      </div>

      <div class="concise-section">
        <h3>🛠️ Co zawiera rozwiązanie:</h3>
        <ul class="concise-list">
          ${keyPoints.join('')}
        </ul>
      </div>

      ${runHint}
    </div>
  `;
}

// Safe single-pass syntax highlighter (never corrupts HTML tags or splits spans across lines)
function wrapTokenLines(text, cls) {
  return text
    .split('\n')
    .map(part => `<span class="${cls}">${escapeHtml(part)}</span>`)
    .join('\n');
}

function tokenize(code, regex, classify) {
  let result = '';
  let lastIndex = 0;
  let m;
  regex.lastIndex = 0;
  while ((m = regex.exec(code)) !== null) {
    if (m.index > lastIndex) {
      result += escapeHtml(code.slice(lastIndex, m.index));
    }
    result += classify(m);
    lastIndex = regex.lastIndex;
    if (m[0].length === 0) regex.lastIndex++;
  }
  if (lastIndex < code.length) {
    result += escapeHtml(code.slice(lastIndex));
  }
  return result;
}

function highlightSyntax(code, ext) {
  if (!code) return '';
  const normalized = code.replace(/\r\n/g, '\n');

  if (ext === 'sql') {
    const re = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|\b(SELECT|INSERT|INTO|UPDATE|DELETE|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|GROUP|ORDER|BY|HAVING|CREATE|TABLE|DATABASE|ALTER|DROP|INDEX|VIEW|UNION|ALL|AS|AND|OR|NOT|NULL|IS|IN|EXISTS|LIKE|BETWEEN|PRIMARY|KEY|FOREIGN|REFERENCES|DEFAULT|AUTO_INCREMENT|VALUES|LIMIT|SET|COUNT|SUM|AVG|MAX|MIN|VARCHAR|INT|DECIMAL|DATE|DATETIME|TEXT|USE|GRANT|USER|IDENTIFIED)\b|\b(\d+(?:\.\d+)?)\b/gi;
    return tokenize(normalized, re, (m) => {
      if (m[1]) return wrapTokenLines(m[1], 'syn-comment');
      if (m[2]) return wrapTokenLines(m[2], 'syn-string');
      if (m[3]) return wrapTokenLines(m[3], 'syn-keyword');
      if (m[4]) return wrapTokenLines(m[4], 'syn-number');
      return escapeHtml(m[0]);
    });
  }

  if (ext === 'php' || ext === 'js') {
    const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\$[a-zA-Z_\x7f-\xff][a-zA-Z0-9_\x7f-\xff]*)|\b(function|return|if|else|elseif|for|foreach|while|do|switch|case|break|continue|new|class|extends|public|private|protected|static|const|let|var|try|catch|throw|echo|print|include|require|include_once|require_once|global|namespace|use|true|false|null|async|await|document|window)\b|\b(\d+(?:\.\d+)?)\b/g;
    return tokenize(normalized, re, (m) => {
      if (m[1]) return wrapTokenLines(m[1], 'syn-comment');
      if (m[2]) return wrapTokenLines(m[2], 'syn-string');
      if (m[3]) return wrapTokenLines(m[3], 'syn-variable');
      if (m[4]) return wrapTokenLines(m[4], 'syn-keyword');
      if (m[5]) return wrapTokenLines(m[5], 'syn-number');
      return escapeHtml(m[0]);
    });
  }

  if (ext === 'html' || ext === 'htm') {
    const re = /(<!--[\s\S]*?-->)|(<\/?[a-zA-Z0-9\-]+|\/?>)|([a-zA-Z\-:]+)(=)("[^"]*"|'[^']*')/g;
    return tokenize(normalized, re, (m) => {
      if (m[1]) return wrapTokenLines(m[1], 'syn-comment');
      if (m[2]) return wrapTokenLines(m[2], 'syn-tag');
      if (m[3]) return `<span class="syn-keyword">${escapeHtml(m[3])}</span>${escapeHtml(m[4])}${wrapTokenLines(m[5], 'syn-string')}`;
      return escapeHtml(m[0]);
    });
  }

  if (ext === 'css' || ext === 'scss') {
    const re = /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(#[0-9a-fA-F]{3,8}\b)|([a-zA-Z\-]+)(\s*:)|\b(\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|pt|s|ms)?)\b/g;
    return tokenize(normalized, re, (m) => {
      if (m[1]) return wrapTokenLines(m[1], 'syn-comment');
      if (m[2]) return wrapTokenLines(m[2], 'syn-string');
      if (m[3]) return wrapTokenLines(m[3], 'syn-number');
      if (m[4]) return `<span class="syn-keyword">${escapeHtml(m[4])}</span>${escapeHtml(m[5])}`;
      if (m[6]) return wrapTokenLines(m[6], 'syn-number');
      return escapeHtml(m[0]);
    });
  }

  return escapeHtml(normalized);
}

function renderCodeWithLineNumbers(code, ext) {
  const highlighted = highlightSyntax(code, ext);
  const lines = highlighted.split('\n');
  return lines
    .map((line, i) => `<span class="code-line"><span class="line-num">${i + 1}</span><span class="line-text">${line || ' '}</span></span>`)
    .join('');
}

function getFileTypeMeta(ext) {
  const map = {
    php: { icon: '🐘', label: 'PHP', cls: 'pill-php' },
    sql: { icon: '💾', label: 'SQL', cls: 'pill-sql' },
    html: { icon: '🌐', label: 'HTML', cls: 'pill-html' },
    htm: { icon: '🌐', label: 'HTML', cls: 'pill-html' },
    css: { icon: '🎨', label: 'CSS', cls: 'pill-css' },
    scss: { icon: '🎨', label: 'SCSS', cls: 'pill-css' },
    js: { icon: '⚡', label: 'JS', cls: 'pill-js' },
    txt: { icon: '📝', label: 'TXT', cls: 'pill-txt' }
  };
  return map[ext] || { icon: '📄', label: (ext || 'PLIK').toUpperCase(), cls: 'pill-txt' };
}

// Initialization
function init() {
  if (typeof EXAM_DATA !== 'undefined' && Array.isArray(EXAM_DATA)) {
    examData = EXAM_DATA;
    finishInit();
  } else {
    fetch('/api/data')
      .then(res => res.json())
      .then(data => {
        examData = data;
        finishInit();
      })
      .catch(err => {
        console.error('Błąd ładowania bazy zadań:', err);
        const grid = document.getElementById('exam-grid');
        grid.innerHTML = '<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">Nie udało się załadować listy zadań</div><p>Uruchom serwer przez <code>npm start</code>.</p></div>';
      });
  }
}

function applyTheme(theme) {
  const normalized = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', normalized);
  const btn = document.getElementById('theme-toggle-btn');
  if (btn) {
    btn.textContent = normalized === 'light' ? '🌙 Ciemny' : '☀️ Jasny';
  }
  try {
    localStorage.setItem('exam-prep-theme', normalized);
  } catch (e) {}
}

function initTheme() {
  let saved = 'dark';
  try {
    saved = localStorage.getItem('exam-prep-theme') || 'dark';
  } catch (e) {}
  applyTheme(saved);
}

function finishInit() {
  initTheme();
  updateStats();
  setupEventListeners();
  renderGrid();
}

// Update Tab Counter Badges
function updateStats() {
  const total = examData.length;
  const countE14 = examData.filter(e => e.category === 'Kwalifikacja_E14').length;
  const countEE09 = examData.filter(e => e.category === 'Kwalifikacja_EE09').length;
  const countCW = examData.filter(e => e.category === 'Cwiczenia_i_Zadania').length;

  const countAllEl = document.getElementById('count-all');
  if (countAllEl) countAllEl.textContent = total;
  const countE14El = document.getElementById('count-e14');
  if (countE14El) countE14El.textContent = countE14;
  const countEE09El = document.getElementById('count-ee09');
  if (countEE09El) countEE09El.textContent = countEE09;
  const countCWEl = document.getElementById('count-cw');
  if (countCWEl) countCWEl.textContent = countCW;
}

// Filter and Render Exam Cards
function getFilteredExams() {
  const query = searchQuery.trim().toLowerCase();

  return examData.filter(item => {
    if (activeCategory !== 'All' && item.category !== activeCategory) {
      return false;
    }

    if (activeChips.has('hasPdf') && (!item.pdfs || item.pdfs.length === 0)) return false;
    if (activeChips.has('hasPhp') && (!item.phps || item.phps.length === 0)) return false;
    if (activeChips.has('hasSql') && (!item.sqls || item.sqls.length === 0)) return false;
    if (activeChips.has('hasHtml') && (!item.htmls || item.htmls.length === 0)) return false;

    if (query !== '') {
      const searchTokens = [
        item.name,
        item.title || '',
        item.description || '',
        item.category,
        item.folder,
        ...(item.technologies || []),
        ...(item.pdfs || []),
        ...(item.htmls || []),
        ...(item.phps || []),
        ...(item.sqls || []),
        ...(item.txts || [])
      ].join(' ').toLowerCase();

      return searchTokens.includes(query);
    }

    return true;
  });
}

function renderGrid() {
  const grid = document.getElementById('exam-grid');
  const summary = document.getElementById('results-count');
  const resetBtn = document.getElementById('reset-filters-btn');
  const filtered = getFilteredExams();
  const hasFilters = activeCategory !== 'All' || activeChips.size > 0 || searchQuery.trim() !== '';

  if (summary) {
    const categoryName = activeCategory === 'All' ? 'wszystkich kategorii' : (CATEGORIES[activeCategory]?.label || activeCategory);
    summary.innerHTML = `Pokazano <strong>${filtered.length}</strong> z <strong>${examData.length}</strong> zadań (${categoryName})`;
  }
  if (resetBtn) {
    resetBtn.classList.toggle('hidden', !hasFilters);
  }

  if (filtered.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">🔍</div>
        <div class="empty-title">Brak wyników wyszukiwania</div>
        <p>Spróbuj zmienić zapytanie lub wyczyść aktywne filtry.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map(item => {
    const catMeta = CATEGORIES[item.category] || { short: item.category, badgeClass: 'cat-badge-e14' };
    
    // Paths
    const primaryPdf = item.mainPdf ? `${item.folder}/${item.mainPdf}` : null;
    const primaryZip = item.mainZip ? `${item.folder}/${item.mainZip}` : null;
    const canDirectOpen = !!item.mainHtml;

    // Compact tech pills for quick scanning
    const techPills = [];
    if (item.htmls && item.htmls.length > 0) techPills.push('<span class="mini-pill pill-html">HTML</span>');
    if (item.scripts && item.scripts.some(s => s.endsWith('.js'))) techPills.push('<span class="mini-pill pill-js">JS</span>');
    if (item.phps && item.phps.length > 0) techPills.push('<span class="mini-pill pill-php">PHP</span>');
    if (item.sqls && item.sqls.length > 0) techPills.push('<span class="mini-pill pill-sql">SQL</span>');

    return `
      <div class="exam-row" data-id="${item.id}">
        <div class="exam-info">
          <span class="cat-badge ${catMeta.badgeClass}">${catMeta.short}</span>
          <div class="exam-title-block">
            <div class="exam-title-wrapper">
              <span class="exam-name">${escapeHtml(item.name)}</span>
              ${item.title && item.title !== item.name ? `<span class="exam-subtitle">— ${escapeHtml(item.title)}</span>` : ''}
            </div>
            ${techPills.length ? `<div class="exam-tech-pills">${techPills.join('')}</div>` : ''}
          </div>
        </div>

        <div class="exam-actions">
          ${canDirectOpen ? `
            <button class="btn btn-open" onclick="openCodeModal('${item.id}', 'preview:html')" title="Otwórz podgląd strony na żywo i kod źródłowy">
              🌐 Podgląd
            </button>
          ` : (item.mainPhp ? `
            <button class="btn btn-open" onclick="handleOpenProject('${item.id}')" title="Wymaga XAMPP (PHP/MySQL) — zobacz instrukcję uruchomienia">
              🐘 Uruchom (XAMPP)
            </button>
          ` : '')}
          <button class="btn btn-code ${!canDirectOpen && !item.mainPhp ? 'btn-primary-code' : ''}" onclick="openCodeModal('${item.id}')" title="Przeglądaj opis, kod źródłowy i kwerendy">
            👁️ Kod i opis
          </button>
          ${primaryPdf ? `<button class="btn btn-pdf" onclick="openCodeModal('${item.id}', 'preview:pdf')" title="Podgląd arkusza PDF">📄 PDF</button>` : ''}
          ${primaryZip ? `<a href="${primaryZip}" class="btn btn-zip" download title="Pobierz paczkę ZIP (.zip)">📦 ZIP</a>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Handling Open Project button
window.handleOpenProject = function(examId) {
  const exam = examData.find(e => e.id === examId);
  if (!exam) return;

  // If exam has a direct HTML file, open it directly in new tab
  if (exam.mainHtml) {
    const targetUrl = `${exam.folder}/${exam.mainHtml}`;
    window.open(targetUrl, '_blank');
    return;
  }

  // If exam is PHP/SQL based, show the helpful explanation modal
  showExplainModal(exam);
};

function showExplainModal(exam) {
  const modal = document.getElementById('explain-modal');
  const folderName = exam.folder.split('/').pop();
  const phpFile = exam.mainPhp ? exam.mainPhp.split('/').pop() : 'index.php';
  const sqlFile = exam.mainSql ? exam.mainSql.split('/').pop() : null;

  document.getElementById('explain-title').textContent = `${exam.name} — Jak uruchomić?`;
  document.getElementById('explain-task-name').textContent = `Zadanie "${exam.title || exam.name}" wymaga serwera PHP i bazy MySQL (XAMPP).`;
  document.getElementById('explain-localhost-url').textContent = `http://localhost/${folderName}/${phpFile}`;
  const sqlEl = document.getElementById('explain-sql-file');
  if (sqlEl) {
    sqlEl.textContent = sqlFile ? sqlFile : 'plik .sql z folderu zadania (jeśli występuje)';
  }
  const folderEl = document.getElementById('explain-htdocs-folder');
  if (folderEl) {
    folderEl.textContent = `C:\\xampp\\htdocs\\${folderName}`;
  }

  // View code button
  document.getElementById('explain-view-code-btn').onclick = () => {
    closeExplainModal();
    openCodeModal(exam.id);
  };

  // Download zip button
  const zipBtn = document.getElementById('explain-download-zip-btn');
  if (exam.mainZip) {
    zipBtn.href = `${exam.folder}/${exam.mainZip}`;
    zipBtn.classList.remove('hidden');
  } else {
    zipBtn.classList.add('hidden');
  }

  // Force open button
  const forceBtn = document.getElementById('explain-force-open-btn');
  if (exam.mainPhp) {
    forceBtn.href = `${exam.folder}/${exam.mainPhp}`;
    forceBtn.classList.remove('hidden');
  } else {
    forceBtn.classList.add('hidden');
  }

  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');
}

function closeExplainModal() {
  const modal = document.getElementById('explain-modal');
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
}

// Code & Solution Modal Logic
window.openCodeModal = function(examId, preferredTab = null) {
  const exam = examData.find(e => e.id === examId);
  if (!exam) return;

  currentModalExam = exam;
  const modal = document.getElementById('code-modal');
  const catMeta = CATEGORIES[exam.category] || { short: exam.category };
  
  document.getElementById('modal-category-badge').textContent = catMeta.short;
  document.getElementById('modal-title').textContent = exam.name;

  // Set modal download ZIP button
  const modalZipBtn = document.getElementById('download-zip-modal-btn');
  if (exam.mainZip) {
    modalZipBtn.href = `${exam.folder}/${exam.mainZip}`;
    modalZipBtn.classList.remove('hidden');
  } else {
    modalZipBtn.classList.add('hidden');
  }

  // Build File Tabs (deduplicated, with clear visual types)
  const tabs = [];
  tabs.push({ key: 'readme', file: 'README.md', type: 'readme', label: '📖 Opis', special: true });

  if (exam.mainHtml) {
    tabs.push({ key: 'preview:html', file: exam.mainHtml, type: 'preview-html', label: '🌐 Podgląd strony', special: true, specialCls: 'special-preview' });
  }
  if (exam.mainPdf) {
    tabs.push({ key: 'preview:pdf', file: exam.mainPdf, type: 'preview-pdf', label: '📄 Arkusz PDF', special: true, specialCls: 'special-pdf' });
  }

  const seenFiles = new Set();
  const addCodeFile = (f, fallbackType) => {
    if (!f || seenFiles.has(f)) return;
    seenFiles.add(f);
    const ext = f.split('.').pop().toLowerCase();
    const meta = getFileTypeMeta(ext);
    tabs.push({
      key: `file:${f}`,
      file: f,
      type: fallbackType || ext,
      label: f.split('/').pop(),
      icon: meta.icon,
      extCls: meta.cls
    });
  };

  if (exam.phps) exam.phps.forEach(f => addCodeFile(f, 'php'));
  if (exam.sqls) exam.sqls.forEach(f => addCodeFile(f, 'sql'));
  if (exam.htmls) exam.htmls.forEach(f => addCodeFile(f, 'html'));
  if (exam.txts) exam.txts.forEach(f => addCodeFile(f, 'txt'));
  if (exam.scripts) exam.scripts.forEach(f => addCodeFile(f, 'code'));

  const tabsContainer = document.getElementById('modal-files-tabs');
  tabsContainer.innerHTML = tabs.map((t) => {
    const extraCls = t.special ? `special-tab ${t.specialCls || ''}` : `code-tab ${t.extCls || ''}`;
    const labelHtml = t.special
      ? escapeHtml(t.label)
      : `<span class="tab-icon">${t.icon}</span>${escapeHtml(t.label)}`;
    return `<button class="file-tab-btn ${extraCls}" data-tab-key="${escapeHtml(t.key)}" onclick="selectModalFile('${escapeQuotes(t.file)}', '${t.type}', '${escapeQuotes(t.key)}')">${labelHtml}</button>`;
  }).join('');

  modal.classList.add('active');
  modal.setAttribute('aria-hidden', 'false');

  const initialTab = (preferredTab && tabs.find(t => t.key === preferredTab)) || tabs[0];
  if (initialTab) {
    selectModalFile(initialTab.file, initialTab.type, initialTab.key);
  }
};

function escapeQuotes(str) {
  return (str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

window.selectModalFile = function(relFilePath, fileType, tabKey = null) {
  if (!currentModalExam) return;

  const activeKey = tabKey || (fileType === 'readme' ? 'readme' : `file:${relFilePath}`);

  // Update tabs active state cleanly by exact data-tab-key
  document.querySelectorAll('#modal-files-tabs .file-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tabKey === activeKey);
  });

  currentModalFile = relFilePath;
  const fullPath = `${currentModalExam.folder}/${relFilePath}`;
  const ext = relFilePath.split('.').pop().toLowerCase();

  const readmeView = document.getElementById('modal-readme-view');
  const previewView = document.getElementById('modal-preview-view');
  const previewFrame = document.getElementById('modal-preview-frame');
  const previewLabel = document.getElementById('preview-label');
  const previewExternalBtn = document.getElementById('preview-external-btn');
  const codeView = document.getElementById('code-container');
  const fileMetaBar = document.getElementById('modal-file-meta');
  const fileMetaBadge = document.getElementById('file-meta-badge');
  const fileMetaPath = document.getElementById('file-meta-path');
  const fileMetaStats = document.getElementById('file-meta-stats');
  const copyCodeBtn = document.getElementById('copy-code-btn');
  const downloadFileBtn = document.getElementById('download-file-btn');
  const openTabBtn = document.getElementById('open-tab-btn');
  const banner = document.getElementById('modal-info-banner');

  // Reset views
  readmeView.classList.add('hidden');
  previewView.classList.add('hidden');
  codeView.classList.add('hidden');
  if (fileMetaBar) fileMetaBar.classList.add('hidden');
  if (banner) banner.classList.add('hidden');
  if (previewFrame && fileType !== 'preview-html' && fileType !== 'preview-pdf') {
    previewFrame.removeAttribute('src');
  }

  // 1. README / Overview Tab
  if (fileType === 'readme' || relFilePath === 'README.md') {
    readmeView.classList.remove('hidden');
    if (copyCodeBtn) copyCodeBtn.classList.add('hidden');
    if (downloadFileBtn) downloadFileBtn.classList.add('hidden');
    if (openTabBtn) openTabBtn.classList.add('hidden');

    readmeView.innerHTML = formatExamDetails(currentModalExam);
    rawFileContent = currentModalExam.readmeContent || currentModalExam.description || '';
    return;
  }

  // 2. Live HTML or PDF Preview Tab
  if (fileType === 'preview-html' || fileType === 'preview-pdf') {
    previewView.classList.remove('hidden');
    if (copyCodeBtn) copyCodeBtn.classList.add('hidden');
    if (downloadFileBtn) downloadFileBtn.classList.add('hidden');
    if (openTabBtn) openTabBtn.classList.add('hidden');

    if (previewLabel) {
      previewLabel.textContent = fileType === 'preview-pdf'
        ? `📄 Arkusz egzaminacyjny: ${relFilePath.split('/').pop()}`
        : `🌐 Podgląd na żywo: ${relFilePath}`;
    }
    if (previewExternalBtn) previewExternalBtn.href = fullPath;
    if (previewFrame) previewFrame.src = fullPath;
    rawFileContent = '';
    return;
  }

  // 3. Source Code View
  codeView.classList.remove('hidden');
  if (copyCodeBtn) copyCodeBtn.classList.remove('hidden');
  if (downloadFileBtn) {
    downloadFileBtn.href = fullPath;
    downloadFileBtn.setAttribute('download', relFilePath.split('/').pop());
    downloadFileBtn.classList.remove('hidden');
  }

  if (['html', 'htm'].includes(ext)) {
    openTabBtn.href = fullPath;
    openTabBtn.classList.remove('hidden');
  } else {
    openTabBtn.classList.add('hidden');
  }

  // Show PHP/XAMPP info banner on .php files so nobody is confused why it doesn't execute here
  if (ext === 'php' && banner) {
    banner.innerHTML = `
      <span>🐘 <strong>Plik PHP (tylko podgląd kodu):</strong> do uruchomienia na żywo z bazą MySQL potrzebny jest XAMPP.</span>
      <button class="banner-link-btn" onclick="const ex = currentModalExam; closeModal(); showExplainModal(ex);">Instrukcja XAMPP →</button>
    `;
    banner.classList.remove('hidden');
  }

  // File meta bar
  const typeMeta = getFileTypeMeta(ext);
  if (fileMetaBar) {
    fileMetaBadge.textContent = typeMeta.label;
    fileMetaBadge.className = `file-type-pill ${typeMeta.cls}`;
    fileMetaPath.textContent = fullPath;
    fileMetaStats.textContent = '';
    fileMetaBar.classList.remove('hidden');
  }

  const codeContentEl = document.getElementById('modal-code-content');
  const displayCode = (text) => {
    rawFileContent = text;
    const lineCount = text ? text.replace(/\r\n/g, '\n').split('\n').length : 0;
    if (fileMetaStats) fileMetaStats.textContent = `${lineCount} linii`;
    codeContentEl.innerHTML = renderCodeWithLineNumbers(text, ext);
  };

  // Check if content is pre-embedded (instant offline load)
  if (currentModalExam.fileContents) {
    const filename = relFilePath.split('/').pop();
    const matchedKey = Object.keys(currentModalExam.fileContents).find(k => k === relFilePath || k.endsWith('/' + filename) || k === filename);
    const cachedContent = matchedKey ? currentModalExam.fileContents[matchedKey] : null;

    if (typeof cachedContent === 'string' && cachedContent.length > 0) {
      displayCode(cachedContent);
      return;
    }
  }

  codeContentEl.textContent = 'Ładowanie zawartości pliku...';

  fetch(`/api/source?file=${encodeURIComponent(fullPath)}`)
    .then(res => {
      if (!res.ok) throw new Error('Błąd HTTP ' + res.status);
      return res.json();
    })
    .then(data => displayCode(data.content))
    .catch(() => {
      fetch(fullPath)
        .then(res => res.text())
        .then(text => displayCode(text))
        .catch(err => {
          codeContentEl.textContent = `Nie udało się bezpośrednio załadować pliku: ${err.message}\n\nUżyj przycisku "Pobierz plik" powyżej.`;
          rawFileContent = '';
        });
    });
};

function closeModal() {
  const modal = document.getElementById('code-modal');
  const previewFrame = document.getElementById('modal-preview-frame');
  if (previewFrame) previewFrame.removeAttribute('src');
  modal.classList.remove('active');
  modal.setAttribute('aria-hidden', 'true');
  currentModalExam = null;
  currentModalFile = null;
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => {
    toast.classList.remove('show');
  }, 2500);
}

// Event Listeners
function setupEventListeners() {
  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('search-clear-btn');

  let debounceTimer = null;
  searchInput.addEventListener('input', (e) => {
    clearTimeout(debounceTimer);
    searchQuery = e.target.value;
    searchClear.classList.toggle('hidden', searchQuery === '');

    debounceTimer = setTimeout(() => {
      renderGrid();
    }, 120);
  });

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    searchClear.classList.add('hidden');
    searchInput.focus();
    renderGrid();
  });

  // Global Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement !== searchInput) {
      e.preventDefault();
      searchInput.focus();
    } else if (e.key === 'Escape') {
      closeModal();
      closeExplainModal();
      closeHelpModal();
    }
  });

  // Category Tabs
  document.querySelectorAll('.cat-tab').forEach(btn => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.cat-tab').forEach(b => b.classList.remove('active'));
      const target = e.currentTarget;
      target.classList.add('active');
      activeCategory = target.dataset.category;
      renderGrid();
    });
  });

  // Chip Filters
  document.querySelectorAll('.chip-btn').forEach(chip => {
    chip.addEventListener('click', (e) => {
      const target = e.currentTarget;
      const filterKey = target.dataset.filter;
      if (activeChips.has(filterKey)) {
        activeChips.delete(filterKey);
        target.classList.remove('active');
      } else {
        activeChips.add(filterKey);
        target.classList.add('active');
      }
      renderGrid();
    });
  });

  // Reset Filters Button
  const resetFiltersBtn = document.getElementById('reset-filters-btn');
  if (resetFiltersBtn) {
    resetFiltersBtn.addEventListener('click', () => {
      searchInput.value = '';
      searchQuery = '';
      searchClear.classList.add('hidden');
      activeCategory = 'All';
      activeChips.clear();
      document.querySelectorAll('.cat-tab').forEach(b => {
        b.classList.toggle('active', b.dataset.category === 'All');
      });
      document.querySelectorAll('.chip-btn').forEach(c => c.classList.remove('active'));
      renderGrid();
    });
  }

  // Modal Closures
  const modalCloseBtn = document.getElementById('modal-close-btn');
  if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeModal);
  const modalBackdrop = document.getElementById('modal-backdrop');
  if (modalBackdrop) modalBackdrop.addEventListener('click', closeModal);

  const explainCloseBtn = document.getElementById('explain-close-btn');
  if (explainCloseBtn) explainCloseBtn.addEventListener('click', closeExplainModal);
  const explainBackdrop = document.getElementById('explain-backdrop');
  if (explainBackdrop) explainBackdrop.addEventListener('click', closeExplainModal);

  // Copy Code Button
  const copyCodeBtn = document.getElementById('copy-code-btn');
  if (copyCodeBtn) {
    copyCodeBtn.addEventListener('click', () => {
      if (!rawFileContent) return;
      navigator.clipboard.writeText(rawFileContent).then(() => {
        showToast('📋 Skopiowano do schowka!');
      }).catch(() => {
        showToast('⚠️ Nie udało się skopiować.');
      });
    });
  }

  // Theme Toggle
  const themeBtn = document.getElementById('theme-toggle-btn');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'dark';
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });
  }

  // Help Modal
  const helpModal = document.getElementById('help-modal');
  const helpBtn = document.getElementById('help-btn');
  if (helpBtn && helpModal) {
    helpBtn.addEventListener('click', () => {
      helpModal.classList.add('active');
      helpModal.setAttribute('aria-hidden', 'false');
    });
  }

  const helpCloseBtn = document.getElementById('help-close-btn');
  if (helpCloseBtn) helpCloseBtn.addEventListener('click', closeHelpModal);
  const helpModalBackdrop = document.getElementById('help-modal-backdrop');
  if (helpModalBackdrop) helpModalBackdrop.addEventListener('click', closeHelpModal);
}

function closeHelpModal() {
  const helpModal = document.getElementById('help-modal');
  if (helpModal) {
    helpModal.classList.remove('active');
    helpModal.setAttribute('aria-hidden', 'true');
  }
}

// Start on DOM ready
document.addEventListener('DOMContentLoaded', init);
