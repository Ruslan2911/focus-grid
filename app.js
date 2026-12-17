(() => {
  'use strict';

  const STORAGE_KEY = 'focus_grid_data_v1';
  const MONTHS_UK = [
    'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
    'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'
  ];

  // --- Утиліти дат (строго локальний час) ---
  function toDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function getYesterdayKey(todayKey) {
    const d = parseDateKey(todayKey);
    d.setDate(d.getDate() - 1);
    return toDateKey(d);
  }

  function formatDisplayDate(key, todayKey) {
    if (key === todayKey) return 'Сьогодні';
    if (key === getYesterdayKey(todayKey)) return 'Учора';
    const d = parseDateKey(key);
    return d.toLocaleDateString('uk-UA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }

  // --- Стан додатку ---
  function createDefaultStore() {
    return {
      version: 1,
      settings: {
        dailyLimit: 5,
        theme: 'dark'
      },
      days: {}
    };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultStore();
      const parsed = JSON.parse(raw);
      return validateStoreShape(parsed) ? parsed : createDefaultStore();
    } catch {
      return createDefaultStore();
    }
  }

  function validateStoreShape(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (!obj.settings || typeof obj.settings !== 'object') return false;
    if (!obj.days || typeof obj.days !== 'object' || Array.isArray(obj.days)) return false;

    const limit = Number(obj.settings.dailyLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 7) return false;
    return true;
  }

  let store = loadStore();
  let todayKey = toDateKey();
  let selectedDateKey = todayKey;
  let viewYear = new Date().getFullYear();
  let viewMonth = new Date().getMonth(); // 0-11

  function saveStore() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  }

  // --- DOM елементи ---
  const els = {
    themeToggle: document.getElementById('theme-toggle'),
    dailyLimitSelect: document.getElementById('daily-limit-select'),
    selectedDateTitle: document.getElementById('selected-date-title'),
    todayBtn: document.getElementById('today-btn'),
    taskCounter: document.getElementById('task-counter'),
    carryoverBanner: document.getElementById('carryover-banner'),
    carryoverText: document.getElementById('carryover-text'),
    carryoverBtn: document.getElementById('carryover-btn'),
    taskForm: document.getElementById('task-form'),
    prioritySelect: document.getElementById('priority-select'),
    taskInput: document.getElementById('task-input'),
    addTaskBtn: document.getElementById('add-task-btn'),
    limitNotice: document.getElementById('limit-notice'),
    taskList: document.getElementById('task-list'),
    emptyState: document.getElementById('empty-state'),
    monthLabel: document.getElementById('month-label'),
    prevMonthBtn: document.getElementById('prev-month-btn'),
    nextMonthBtn: document.getElementById('next-month-btn'),
    heatmapGrid: document.getElementById('heatmap-grid'),
    monthStats: document.getElementById('month-stats'),
    openExportBtn: document.getElementById('open-export-btn'),
    openImportBtn: document.getElementById('open-import-btn'),
    exportModal: document.getElementById('export-modal'),
    exportForm: document.getElementById('export-form'),
    exportPassword: document.getElementById('export-password'),
    exportPasswordConfirm: document.getElementById('export-password-confirm'),
    exportError: document.getElementById('export-error'),
    closeExportModal: document.getElementById('close-export-modal'),
    importModal: document.getElementById('import-modal'),
    importForm: document.getElementById('import-form'),
    importFile: document.getElementById('import-file'),
    importPassword: document.getElementById('import-password'),
    importError: document.getElementById('import-error'),
    closeImportModal: document.getElementById('close-import-modal'),
    toast: document.getElementById('toast')
  };

  // --- Сортування та робота з завданнями ---
  function getDayTasks(dateKey) {
    const list = store.days[dateKey];
    return Array.isArray(list) ? list : [];
  }

  function sortTasks(tasks) {
    return [...tasks].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.createdAt - b.createdAt;
    });
  }

  function setDayTasks(dateKey, tasks) {
    if (tasks.length === 0) {
      delete store.days[dateKey];
    } else {
      store.days[dateKey] = sortTasks(tasks);
    }
    saveStore();
  }

  function addTask(dateKey, text, priority) {
    const tasks = getDayTasks(dateKey);
    if (tasks.length >= store.settings.dailyLimit) return false;

    const newTask = {
      id: (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      text: text.trim(),
      priority: Number(priority),
      done: false,
      createdAt: Date.now()
    };
    setDayTasks(dateKey, [...tasks, newTask]);
    return true;
  }

  function toggleTaskDone(dateKey, taskId) {
    const tasks = getDayTasks(dateKey).map((t) =>
      t.id === taskId ? { ...t, done: !t.done } : t
    );
    setDayTasks(dateKey, tasks);
  }

  function cycleTaskPriority(dateKey, taskId) {
    const tasks = getDayTasks(dateKey).map((t) => {
      if (t.id !== taskId) return t;
      const nextPriority = t.priority >= 3 ? 1 : t.priority + 1;
      return { ...t, priority: nextPriority };
    });
    setDayTasks(dateKey, tasks);
  }

  function updateTaskText(dateKey, taskId, newText) {
    const trimmed = newText.trim();
    if (!trimmed) return;
    const tasks = getDayTasks(dateKey).map((t) =>
      t.id === taskId ? { ...t, text: trimmed } : t
    );
    setDayTasks(dateKey, tasks);
  }

  function deleteTask(dateKey, taskId) {
    const tasks = getDayTasks(dateKey).filter((t) => t.id !== taskId);
    setDayTasks(dateKey, tasks);
  }

  function getCarryoverCandidates() {
    if (selectedDateKey !== todayKey) return [];
    const yesterdayTasks = getDayTasks(getYesterdayKey(todayKey));
    const unfinished = sortTasks(yesterdayTasks).filter((t) => !t.done);
    const remainingSlots = store.settings.dailyLimit - getDayTasks(todayKey).length;
    if (remainingSlots <= 0 || unfinished.length === 0) return [];
    return unfinished.slice(0, remainingSlots);
  }

  function carryOverFromYesterday() {
    const yesterdayKey = getYesterdayKey(todayKey);
    const candidates = getCarryoverCandidates();
    if (candidates.length === 0) return;

    const candidateIds = new Set(candidates.map((c) => c.id));
    const todayTasks = getDayTasks(todayKey);
    const copied = candidates.map((c, idx) => ({
      ...c,
      id: (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${idx}`,
      createdAt: Date.now() + idx
    }));

    setDayTasks(todayKey, [...todayTasks, ...copied]);
    // Видаляємо перенесені з учора, щоб не дублювати незавершені
    const remainingYesterday = getDayTasks(yesterdayKey).filter((t) => !candidateIds.has(t.id));
    setDayTasks(yesterdayKey, remainingYesterday);

    renderAll();
    showToast(`Перенесено завдань: ${copied.length}`);
  }

  // --- Рендеринг ---
  function applyTheme() {
    const theme = store.settings.theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'light' ? '#f6f8fa' : '#0d1117');
    }
  }

  function renderTasksPanel() {
    const limit = store.settings.dailyLimit;
    els.dailyLimitSelect.value = String(limit);

    els.selectedDateTitle.textContent = formatDisplayDate(selectedDateKey, todayKey);
    els.todayBtn.classList.toggle('hidden', selectedDateKey === todayKey);

    const tasks = sortTasks(getDayTasks(selectedDateKey));
    const completedCount = tasks.filter((t) => t.done).length;
    els.taskCounter.textContent = `${tasks.length} / ${limit} (виконано ${completedCount})`;

    const isLimitReached = tasks.length >= limit;
    els.taskInput.disabled = isLimitReached;
    els.addTaskBtn.disabled = isLimitReached;
    els.prioritySelect.disabled = isLimitReached;
    els.limitNotice.classList.toggle('hidden', !isLimitReached);

    // Банер переносу вчорашніх завдань
    const candidates = getCarryoverCandidates();
    if (candidates.length > 0) {
      els.carryoverText.textContent = `З учора залишилось незакритих завдань: ${candidates.length}`;
      els.carryoverBanner.classList.remove('hidden');
    } else {
      els.carryoverBanner.classList.add('hidden');
    }

    // Список завдань
    els.taskList.innerHTML = '';
    els.emptyState.classList.toggle('hidden', tasks.length > 0);

    for (const task of tasks) {
      const li = document.createElement('li');
      li.className = `task-item${task.done ? ' done' : ''}`;

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'task-checkbox';
      checkbox.checked = task.done;
      checkbox.setAttribute('aria-label', `Позначити "${task.text}"`);
      checkbox.addEventListener('change', () => {
        toggleTaskDone(selectedDateKey, task.id);
        renderAll();
      });

      const badge = document.createElement('button');
      badge.type = 'button';
      badge.className = `priority-badge priority-${task.priority}`;
      badge.textContent = `P${task.priority}`;
      badge.title = 'Натисніть, щоб змінити пріоритет';
      badge.addEventListener('click', () => {
        cycleTaskPriority(selectedDateKey, task.id);
        renderAll();
      });

      const textSpan = document.createElement('span');
      textSpan.className = 'task-text';
      textSpan.textContent = task.text;

      const actions = document.createElement('div');
      actions.className = 'task-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'task-action-btn';
      editBtn.textContent = '✎';
      editBtn.title = 'Редагувати';
      editBtn.addEventListener('click', () => {
        startInlineEdit(li, textSpan, task);
      });

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'task-action-btn delete';
      deleteBtn.textContent = '×';
      deleteBtn.title = 'Видалити';
      deleteBtn.addEventListener('click', () => {
        deleteTask(selectedDateKey, task.id);
        renderAll();
      });

      actions.append(editBtn, deleteBtn);
      li.append(checkbox, badge, textSpan, actions);
      els.taskList.appendChild(li);
    }
  }

  function startInlineEdit(li, textSpan, task) {
    if (li.querySelector('.task-edit-input')) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'task-edit-input';
    input.maxLength = 140;
    input.value = task.text;

    li.replaceChild(input, textSpan);
    input.focus();
    input.select();

    let saved = false;
    const commit = () => {
      if (saved) return;
      saved = true;
      updateTaskText(selectedDateKey, task.id, input.value);
      renderAll();
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') commit();
      if (e.key === 'Escape') {
        saved = true;
        renderAll();
      }
    });
    input.addEventListener('blur', commit);
  }

  function getIntensityLevel(completedCount) {
    if (completedCount <= 0) return 0;
    if (completedCount === 1) return 1;
    if (completedCount === 2) return 2;
    if (completedCount <= 4) return 3;
    return 4;
  }

  function renderHeatmap() {
    els.monthLabel.textContent = `${MONTHS_UK[viewMonth]} ${viewYear}`;
    els.heatmapGrid.innerHTML = '';

    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Перетворюємо день тижня на 0=Пн ... 6=Нд
    const startOffset = (firstDay.getDay() + 6) % 7;

    for (let i = 0; i < startOffset; i++) {
      const spacer = document.createElement('div');
      spacer.className = 'day-cell spacer';
      spacer.setAttribute('aria-hidden', 'true');
      els.heatmapGrid.appendChild(spacer);
    }

    let monthCompletedTotal = 0;
    let activeDaysCount = 0;

    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(viewYear, viewMonth, day);
      const key = toDateKey(dateObj);
      const tasks = getDayTasks(key);
      const completed = tasks.filter((t) => t.done).length;
      const isFuture = key > todayKey;

      if (!isFuture) {
        monthCompletedTotal += completed;
        if (completed > 0) activeDaysCount += 1;
      }

      const level = getIntensityLevel(completed);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `day-cell level-${level}`;
      if (key === selectedDateKey) cell.classList.add('selected');
      if (key === todayKey) cell.classList.add('is-today');
      if (isFuture) {
        cell.classList.add('future');
        cell.disabled = true;
      }

      cell.textContent = String(day);
      const dateReadable = dateObj.toLocaleDateString('uk-UA', {
        day: 'numeric',
        month: 'long'
      });
      cell.title = isFuture
        ? `${dateReadable} (майбутній день)`
        : `${dateReadable}: виконано ${completed} з ${tasks.length} завдань`;
      cell.setAttribute('aria-label', cell.title);

      if (!isFuture) {
        cell.addEventListener('click', () => {
          selectedDateKey = key;
          renderAll();
        });
      }

      els.heatmapGrid.appendChild(cell);
    }

    els.monthStats.textContent = `Виконано за місяць: ${monthCompletedTotal} · Активних днів: ${activeDaysCount}`;
  }

  function renderAll() {
    todayKey = toDateKey();
    applyTheme();
    renderTasksPanel();
    renderHeatmap();
  }

  // --- Шифрування Web Crypto API (PBKDF2 + AES-GCM) ---
  function uint8ToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToUint8(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  async function deriveAesKey(password, salt, iterations) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Шифрування недоступне. Відкрийте додаток через HTTPS або localhost.');
    }
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt,
        iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptBackup(dataObj, password) {
    const iterations = 210000;
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt, iterations);

    const encoded = new TextEncoder().encode(JSON.stringify(dataObj));
    const encryptedBuffer = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encoded
    );

    return {
      app: 'focus-grid',
      version: 1,
      kdf: 'PBKDF2-SHA256',
      iterations,
      salt: uint8ToBase64(salt),
      iv: uint8ToBase64(iv),
      ciphertext: uint8ToBase64(new Uint8Array(encryptedBuffer))
    };
  }

  async function decryptBackup(payload, password) {
    if (!payload || payload.app !== 'focus-grid' || !payload.salt || !payload.iv || !payload.ciphertext) {
      throw new Error('Некоректний формат файлу резервної копії.');
    }
    const salt = base64ToUint8(payload.salt);
    const iv = base64ToUint8(payload.iv);
    const ciphertext = base64ToUint8(payload.ciphertext);
    const iterations = Number(payload.iterations) || 210000;

    const key = await deriveAesKey(password, salt, iterations);
    try {
      const decryptedBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        ciphertext
      );
      const jsonStr = new TextDecoder().decode(decryptedBuffer);
      const parsed = JSON.parse(jsonStr);
      if (!validateStoreShape(parsed)) {
        throw new Error('Дані всередині бекапу пошкоджені.');
      }
      return parsed;
    } catch {
      throw new Error('Невірний пароль або пошкоджений файл.');
    }
  }

  // --- Модальні вікна та сповіщення ---
  let toastTimer = null;
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, 3000);
  }

  function openModal(modal) {
    modal.classList.remove('hidden');
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add('hidden');
    modal.querySelectorAll('input').forEach((inp) => {
      inp.value = '';
    });
    modal.querySelectorAll('.form-error').forEach((err) => {
      err.textContent = '';
      err.classList.add('hidden');
    });
  }

  // --- Обробники подій ---
  els.themeToggle.addEventListener('click', () => {
    store.settings.theme = store.settings.theme === 'dark' ? 'light' : 'dark';
    saveStore();
    applyTheme();
  });

  els.dailyLimitSelect.addEventListener('change', () => {
    const val = Number(els.dailyLimitSelect.value);
    if (val >= 1 && val <= 7) {
      store.settings.dailyLimit = val;
      saveStore();
      renderTasksPanel();
      showToast(`Денний ліміт змінено на ${val}`);
    }
  });

  els.todayBtn.addEventListener('click', () => {
    todayKey = toDateKey();
    selectedDateKey = todayKey;
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
    renderAll();
  });

  els.carryoverBtn.addEventListener('click', carryOverFromYesterday);

  els.taskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = els.taskInput.value.trim();
    if (!text) return;

    const added = addTask(selectedDateKey, text, els.prioritySelect.value);
    if (added) {
      els.taskInput.value = '';
      renderAll();
    }
  });

  els.prevMonthBtn.addEventListener('click', () => {
    if (viewMonth === 0) {
      viewMonth = 11;
      viewYear -= 1;
    } else {
      viewMonth -= 1;
    }
    renderHeatmap();
  });

  els.nextMonthBtn.addEventListener('click', () => {
    if (viewMonth === 11) {
      viewMonth = 0;
      viewYear += 1;
    } else {
      viewMonth += 1;
    }
    renderHeatmap();
  });

  // Експорт
  els.openExportBtn.addEventListener('click', () => openModal(els.exportModal));
  els.closeExportModal.addEventListener('click', () => closeModal('export-modal'));

  els.exportForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.exportError.classList.add('hidden');

    const p1 = els.exportPassword.value;
    const p2 = els.exportPasswordConfirm.value;
    if (p1 !== p2) {
      els.exportError.textContent = 'Паролі не співпадають.';
      els.exportError.classList.remove('hidden');
      return;
    }

    try {
      const payload = await encryptBackup(store, p1);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `focus-backup-${toDateKey()}.enc.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      closeModal('export-modal');
      showToast('Зашифровану копію збережено');
    } catch (err) {
      els.exportError.textContent = err.message;
      els.exportError.classList.remove('hidden');
    }
  });

  // Імпорт (повна заміна)
  els.openImportBtn.addEventListener('click', () => openModal(els.importModal));
  els.closeImportModal.addEventListener('click', () => closeModal('import-modal'));

  els.importForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    els.importError.classList.add('hidden');

    const file = els.importFile.files[0];
    const password = els.importPassword.value;
    if (!file) return;

    try {
      const fileText = await file.text();
      const payload = JSON.parse(fileText);
      const restoredStore = await decryptBackup(payload, password);

      store = restoredStore;
      saveStore();

      todayKey = toDateKey();
      selectedDateKey = todayKey;
      const now = new Date();
      viewYear = now.getFullYear();
      viewMonth = now.getMonth();

      closeModal('import-modal');
      renderAll();
      showToast('Дані успішно відновлено');
    } catch (err) {
      els.importError.textContent = err.message || 'Помилка імпорту.';
      els.importError.classList.remove('hidden');
    }
  });

  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => closeModal(el.getAttribute('data-close')));
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal('export-modal');
      closeModal('import-modal');
    }
  });

  // Автооновлення при зміні доби, якщо вкладка залишилася відкритою
  setInterval(() => {
    const current = toDateKey();
    if (current !== todayKey) {
      todayKey = current;
      selectedDateKey = current;
      const now = new Date();
      viewYear = now.getFullYear();
      viewMonth = now.getMonth();
      renderAll();
    }
  }, 60000);

  // Реєстрація Service Worker для PWA
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  renderAll();
})();