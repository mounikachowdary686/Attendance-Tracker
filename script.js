/**
 * Attendance Tracker - Plain JavaScript Dashboard Controller
 * ----------------------------------------------------------
 * Features:
 * - Add, View, Edit, and Delete subjects (CRUD)
 * - Automatic per-subject and overall attendance percentage calculation
 * - Color indicator: Green for >= 75%, Red for < 75%
 * - Input validation (attended classes cannot exceed total classes)
 * - Collapsible sidebar navigation & responsive mobile drawer
 * - Persistent storage using browser Local Storage
 */

// ============================================================================
// 1. Constants & Application State
// ============================================================================

const STORAGE_KEY = 'attendanceTracker_subjects_v1';
const SIDEBAR_STATE_KEY = 'attendanceTracker_sidebarCollapsed';
const TARGET_PERCENTAGE = 75;

let subjects = loadSubjectsFromStorage();
let editingSubjectId = null;
let pendingDeleteId = null;
let isClearingAll = false;
let currentFilter = 'all'; // 'all' | 'safe' | 'low'
let searchQuery = '';

// ============================================================================
// 2. DOM Element References
// ============================================================================

// Sidebar & Navigation elements
const appShell = document.getElementById('app-shell');
const sidebar = document.getElementById('sidebar');
const sidebarToggleBtn = document.getElementById('sidebar-toggle-btn');
const mobileMenuBtn = document.getElementById('mobile-menu-btn');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const sidebarNavItems = document.querySelectorAll('.sidebar-item[data-nav]');

// Header & Overview Statistic Cards
const focusAddBtn = document.getElementById('focus-add-btn');
const overallPercentageEl = document.getElementById('overall-percentage');
const overallStatusTextEl = document.getElementById('overall-status-text');
const overallProgressContainer = document.getElementById('overall-progress-bar-container');
const overallProgressFill = document.getElementById('overall-progress-fill');
const totalSubjectsCountEl = document.getElementById('total-subjects-count');
const totalClassesRatioEl = document.getElementById('total-classes-ratio');
const safeSubjectsCountEl = document.getElementById('safe-subjects-count');
const lowSubjectsCountEl = document.getElementById('low-subjects-count');

// Form elements
const subjectForm = document.getElementById('subject-form');
const formHeading = document.getElementById('form-heading');
const formDescription = document.getElementById('form-description');
const subjectNameInput = document.getElementById('subject-name');
const totalClassesInput = document.getElementById('total-classes');
const attendedClassesInput = document.getElementById('attended-classes');
const previewPercentageEl = document.getElementById('preview-percentage');
const formErrorEl = document.getElementById('form-error');
const submitBtn = document.getElementById('submit-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

// List & Filter elements
const searchInput = document.getElementById('search-input');
const filterTabs = document.querySelectorAll('.filter-tab');
const emptyStateEl = document.getElementById('empty-state');
const noResultsStateEl = document.getElementById('no-results-state');
const resetFiltersBtn = document.getElementById('reset-filters-btn');
const tableWrapperEl = document.getElementById('table-wrapper');
const subjectsTbody = document.getElementById('subjects-tbody');

// Modal & Clear All button
const deleteModal = document.getElementById('delete-modal');
const modalTitleEl = document.getElementById('modal-title');
const modalMessageEl = document.getElementById('modal-message');
const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
const clearAllBtn = document.getElementById('clear-all-btn');

// ============================================================================
// 3. Local Storage Helper Functions
// ============================================================================

/**
 * Loads saved subjects from browser Local Storage.
 */
function loadSubjectsFromStorage() {
  try {
    const rawData = localStorage.getItem(STORAGE_KEY);
    if (!rawData) {
      return [];
    }
    const parsedData = JSON.parse(rawData);
    return Array.isArray(parsedData) ? parsedData : [];
  } catch (error) {
    console.error('Could not read subjects from Local Storage:', error);
    return [];
  }
}

/**
 * Saves the current subjects array to browser Local Storage.
 */
function saveSubjectsToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(subjects));
  } catch (error) {
    console.error('Could not save subjects to Local Storage:', error);
  }
}

/**
 * Restores desktop sidebar collapse state from Local Storage.
 */
function restoreSidebarState() {
  try {
    const isCollapsed = localStorage.getItem(SIDEBAR_STATE_KEY) === 'true';
    appShell.classList.toggle('is-sidebar-collapsed', isCollapsed);
    sidebarToggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
  } catch {
    // Ignore storage access errors
  }
}

// ============================================================================
// 4. Calculation & Formatting Helpers
// ============================================================================

/**
 * Calculates attendance percentage safely (avoids division by zero).
 */
function calculatePercentage(attended, total) {
  if (total <= 0) {
    return 0;
  }
  return (attended / total) * 100;
}

/**
 * Generates a unique ID for each subject record.
 */
function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'subj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
}

/**
 * Provides an actionable attendance insight for each subject row.
 */
function getAttendanceTip(attended, total) {
  if (total === 0) {
    return 'No classes held yet';
  }
  const percentage = calculatePercentage(attended, total);
  if (percentage >= TARGET_PERCENTAGE) {
    const canMiss = Math.floor((attended - 0.75 * total) / 0.75);
    if (canMiss <= 0) {
      return 'On track · Do not miss next class';
    }
    return `On track · Can miss ${canMiss} ${canMiss === 1 ? 'class' : 'classes'}`;
  } else {
    const needToAttend = Math.ceil((0.75 * total - attended) / 0.25);
    return `Below 75% · Attend next ${needToAttend} ${needToAttend === 1 ? 'class' : 'classes'}`;
  }
}

// ============================================================================
// 5. Input Validation
// ============================================================================

/**
 * Validates form inputs so subject name is present, class counts are whole
 * non-negative numbers, and attended classes do not exceed total classes.
 */
function validateSubjectInputs(nameValue, totalValue, attendedValue) {
  const trimmedName = nameValue.trim();
  const total = Number(totalValue);
  const attended = Number(attendedValue);

  clearInputErrors();

  if (!trimmedName) {
    subjectNameInput.classList.add('is-invalid');
    return {
      isValid: false,
      errorMessage: 'Please enter a subject name.'
    };
  }

  if (totalValue === '' || Number.isNaN(total) || total < 0 || !Number.isInteger(total)) {
    totalClassesInput.classList.add('is-invalid');
    return {
      isValid: false,
      errorMessage: 'Total classes must be a whole number (0 or greater).'
    };
  }

  if (
    attendedValue === '' ||
    Number.isNaN(attended) ||
    attended < 0 ||
    !Number.isInteger(attended)
  ) {
    attendedClassesInput.classList.add('is-invalid');
    return {
      isValid: false,
      errorMessage: 'Attended classes must be a whole number (0 or greater).'
    };
  }

  if (attended > total) {
    attendedClassesInput.classList.add('is-invalid');
    return {
      isValid: false,
      errorMessage: 'Attended classes cannot exceed total classes.'
    };
  }

  return {
    isValid: true,
    errorMessage: '',
    data: {
      name: trimmedName,
      totalClasses: total,
      attendedClasses: attended
    }
  };
}

function showFormError(message) {
  formErrorEl.textContent = message;
  formErrorEl.hidden = false;
}

function clearInputErrors() {
  formErrorEl.textContent = '';
  formErrorEl.hidden = true;
  subjectNameInput.classList.remove('is-invalid');
  totalClassesInput.classList.remove('is-invalid');
  attendedClassesInput.classList.remove('is-invalid');
}

/**
 * Updates the live percentage preview inside the form as the user types.
 */
function updateFormPreview() {
  const totalVal = totalClassesInput.value;
  const attendedVal = attendedClassesInput.value;

  if (totalVal === '' || attendedVal === '') {
    previewPercentageEl.textContent = '—';
    previewPercentageEl.className = 'preview-value tabular-nums status-neutral';
    return;
  }

  const total = Number(totalVal);
  const attended = Number(attendedVal);

  if (Number.isNaN(total) || Number.isNaN(attended) || total < 0 || attended < 0) {
    previewPercentageEl.textContent = 'Invalid numbers';
    previewPercentageEl.className = 'preview-value status-red';
    return;
  }

  if (attended > total) {
    previewPercentageEl.textContent = 'Attended exceeds total';
    previewPercentageEl.className = 'preview-value status-red';
    return;
  }

  if (total === 0) {
    previewPercentageEl.textContent = '0.0%';
    previewPercentageEl.className = 'preview-value tabular-nums status-red';
    return;
  }

  const pct = calculatePercentage(attended, total);
  const statusClass = pct >= TARGET_PERCENTAGE ? 'status-green' : 'status-red';
  previewPercentageEl.textContent = `${pct.toFixed(1)}%`;
  previewPercentageEl.className = `preview-value tabular-nums ${statusClass}`;
}

// ============================================================================
// 6. CRUD Operations (Create, Read, Update, Delete)
// ============================================================================

/**
 * CREATE: Adds a new subject and persists to Local Storage.
 */
function addSubject(subjectData) {
  const newSubject = {
    id: generateId(),
    name: subjectData.name,
    totalClasses: subjectData.totalClasses,
    attendedClasses: subjectData.attendedClasses
  };

  subjects.unshift(newSubject);
  saveSubjectsToStorage();
  renderApp();
}

/**
 * UPDATE: Updates an existing subject by ID and saves to Local Storage.
 */
function updateSubject(id, updatedData) {
  subjects = subjects.map((subject) => {
    if (subject.id === id) {
      return {
        ...subject,
        name: updatedData.name,
        totalClasses: updatedData.totalClasses,
        attendedClasses: updatedData.attendedClasses
      };
    }
    return subject;
  });

  saveSubjectsToStorage();
  exitEditMode();
  renderApp();
}

/**
 * QUICK UPDATE: Logs +1 Present or +1 Missed directly from a table row.
 */
function quickLogClass(id, wasPresent) {
  subjects = subjects.map((subject) => {
    if (subject.id === id) {
      return {
        ...subject,
        totalClasses: subject.totalClasses + 1,
        attendedClasses: wasPresent ? subject.attendedClasses + 1 : subject.attendedClasses
      };
    }
    return subject;
  });

  if (editingSubjectId === id) {
    const updated = subjects.find((item) => item.id === id);
    if (updated) {
      totalClassesInput.value = updated.totalClasses;
      attendedClassesInput.value = updated.attendedClasses;
      updateFormPreview();
    }
  }

  saveSubjectsToStorage();
  renderApp();
}

/**
 * DELETE: Removes a subject by ID and saves to Local Storage.
 */
function deleteSubject(id) {
  subjects = subjects.filter((subject) => subject.id !== id);

  if (editingSubjectId === id) {
    exitEditMode();
  }

  saveSubjectsToStorage();
  renderApp();
}

/**
 * Populates the form to edit a chosen subject.
 */
function startEditSubject(id) {
  const subjectToEdit = subjects.find((subject) => subject.id === id);
  if (!subjectToEdit) {
    return;
  }

  editingSubjectId = id;
  subjectNameInput.value = subjectToEdit.name;
  totalClassesInput.value = subjectToEdit.totalClasses;
  attendedClassesInput.value = subjectToEdit.attendedClasses;

  formHeading.textContent = 'Edit Subject';
  formDescription.textContent = `Updating details for "${subjectToEdit.name}".`;
  submitBtn.textContent = 'Save Changes';
  cancelEditBtn.hidden = false;

  clearInputErrors();
  updateFormPreview();
  renderSubjectsTable();

  subjectForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  subjectNameInput.focus();
}

/**
 * Resets the form back to "Add New Subject" mode.
 */
function exitEditMode() {
  editingSubjectId = null;
  subjectForm.reset();
  formHeading.textContent = 'Add New Subject';
  formDescription.textContent = 'Enter your subject details to calculate attendance.';
  submitBtn.textContent = 'Add Subject';
  cancelEditBtn.hidden = true;
  clearInputErrors();
  updateFormPreview();
  renderSubjectsTable();
}

// ============================================================================
// 7. Rendering Functions (Statistic Cards & Rounded-Row Table)
// ============================================================================

function renderApp() {
  renderOverallSummary();
  renderSubjectsTable();
  clearAllBtn.hidden = subjects.length === 0;
}

/**
 * Updates the 4 top statistic cards with overall & breakdown numbers.
 */
function renderOverallSummary() {
  const totalSubjects = subjects.length;
  let totalAttendedSum = 0;
  let totalHeldSum = 0;
  let safeCount = 0;
  let lowCount = 0;

  subjects.forEach((subject) => {
    totalAttendedSum += subject.attendedClasses;
    totalHeldSum += subject.totalClasses;

    const pct = calculatePercentage(subject.attendedClasses, subject.totalClasses);
    if (subject.totalClasses > 0 && pct >= TARGET_PERCENTAGE) {
      safeCount += 1;
    } else if (subject.totalClasses > 0) {
      lowCount += 1;
    }
  });

  totalSubjectsCountEl.textContent = String(totalSubjects);
  totalClassesRatioEl.textContent = `${totalAttendedSum} / ${totalHeldSum}`;
  safeSubjectsCountEl.textContent = String(safeCount);
  lowSubjectsCountEl.textContent = String(lowCount);

  if (totalHeldSum === 0) {
    overallPercentageEl.textContent = '0.0%';
    overallPercentageEl.className = 'stat-value tabular-nums status-neutral';
    overallStatusTextEl.textContent =
      totalSubjects === 0 ? 'No subjects added yet' : 'No classes recorded yet';
    overallStatusTextEl.className = 'stat-note status-neutral';
    overallProgressFill.style.width = '0%';
    overallProgressFill.className = 'progress-fill';
    overallProgressContainer.setAttribute('aria-valuenow', '0');
    return;
  }

  const overallPct = calculatePercentage(totalAttendedSum, totalHeldSum);
  const isSafe = overallPct >= TARGET_PERCENTAGE;
  const formattedPct = overallPct.toFixed(1);

  overallPercentageEl.textContent = `${formattedPct}%`;
  overallPercentageEl.className = `stat-value tabular-nums ${isSafe ? 'status-green' : 'status-red'}`;

  overallStatusTextEl.textContent = isSafe
    ? 'On track (75% or above)'
    : 'Needs attention (below 75%)';
  overallStatusTextEl.className = `stat-note ${isSafe ? 'status-green' : 'status-red'}`;

  overallProgressFill.style.width = `${Math.min(100, overallPct)}%`;
  overallProgressFill.className = `progress-fill ${isSafe ? 'is-green' : 'is-red'}`;
  overallProgressContainer.setAttribute('aria-valuenow', formattedPct);
}

/**
 * Applies active filters/search and renders rounded subject rows.
 */
function renderSubjectsTable() {
  if (subjects.length === 0) {
    emptyStateEl.hidden = false;
    noResultsStateEl.hidden = true;
    tableWrapperEl.hidden = true;
    subjectsTbody.innerHTML = '';
    return;
  }

  emptyStateEl.hidden = true;

  const filteredSubjects = subjects.filter((subject) => {
    const matchesSearch = subject.name.toLowerCase().includes(searchQuery.toLowerCase());
    if (!matchesSearch) {
      return false;
    }

    const pct = calculatePercentage(subject.attendedClasses, subject.totalClasses);
    if (currentFilter === 'safe') {
      return subject.totalClasses > 0 && pct >= TARGET_PERCENTAGE;
    }
    if (currentFilter === 'low') {
      return subject.totalClasses === 0 || pct < TARGET_PERCENTAGE;
    }
    return true;
  });

  if (filteredSubjects.length === 0) {
    noResultsStateEl.hidden = false;
    tableWrapperEl.hidden = true;
    subjectsTbody.innerHTML = '';
    return;
  }

  noResultsStateEl.hidden = true;
  tableWrapperEl.hidden = false;
  subjectsTbody.innerHTML = '';

  filteredSubjects.forEach((subject) => {
    const pct = calculatePercentage(subject.attendedClasses, subject.totalClasses);
    const isSafe = subject.totalClasses > 0 && pct >= TARGET_PERCENTAGE;
    const colorClass = isSafe ? 'status-green' : 'status-red';
    const barClass = isSafe ? 'is-green' : 'is-red';
    const formattedPct = subject.totalClasses > 0 ? `${pct.toFixed(1)}%` : '0.0%';

    const row = document.createElement('tr');
    if (editingSubjectId === subject.id) {
      row.classList.add('is-editing');
    }

    // Subject Name + Tip
    const nameCell = document.createElement('td');
    nameCell.setAttribute('data-label', 'Subject');
    nameCell.className = 'subject-name-cell';
    const nameTitle = document.createElement('span');
    nameTitle.textContent = subject.name;
    const tipText = document.createElement('span');
    tipText.className = `subject-subtext ${subject.totalClasses === 0 ? 'status-neutral' : colorClass}`;
    tipText.textContent = getAttendanceTip(subject.attendedClasses, subject.totalClasses);
    nameCell.append(nameTitle, tipText);

    // Attended / Total Ratio
    const ratioCell = document.createElement('td');
    ratioCell.setAttribute('data-label', 'Attended / Total');
    ratioCell.className = 'ratio-cell text-right tabular-nums';
    ratioCell.textContent = `${subject.attendedClasses} / ${subject.totalClasses}`;

    // Percentage + Progress Bar
    const pctCell = document.createElement('td');
    pctCell.setAttribute('data-label', 'Attendance');
    pctCell.className = 'percentage-cell text-right';

    const pctValue = document.createElement('span');
    pctValue.className = `percentage-value tabular-nums ${colorClass}`;
    pctValue.textContent = formattedPct;

    const progressTrack = document.createElement('div');
    progressTrack.className = 'progress-track';
    const progressFill = document.createElement('div');
    progressFill.className = `progress-fill ${barClass}`;
    progressFill.style.width = `${Math.min(100, pct)}%`;
    progressTrack.appendChild(progressFill);
    pctCell.append(pctValue, progressTrack);

    // Quick Log Buttons
    const quickLogCell = document.createElement('td');
    quickLogCell.setAttribute('data-label', 'Quick Log');
    const quickGroup = document.createElement('div');
    quickGroup.className = 'quick-log-group';

    const presentBtn = document.createElement('button');
    presentBtn.type = 'button';
    presentBtn.className = 'btn-table btn-present';
    presentBtn.textContent = '+1 Present';
    presentBtn.title = `Mark 1 attended class for ${subject.name}`;
    presentBtn.addEventListener('click', () => quickLogClass(subject.id, true));

    const missedBtn = document.createElement('button');
    missedBtn.type = 'button';
    missedBtn.className = 'btn-table btn-absent';
    missedBtn.textContent = '+1 Missed';
    missedBtn.title = `Mark 1 missed class for ${subject.name}`;
    missedBtn.addEventListener('click', () => quickLogClass(subject.id, false));

    quickGroup.append(presentBtn, missedBtn);
    quickLogCell.appendChild(quickGroup);

    // Edit & Delete Actions
    const actionsCell = document.createElement('td');
    actionsCell.setAttribute('data-label', 'Actions');
    actionsCell.className = 'text-right';
    const actionsGroup = document.createElement('div');
    actionsGroup.className = 'row-actions-group';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn-table';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => startEditSubject(subject.id));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-table btn-delete-row';
    deleteBtn.textContent = 'Delete';
    deleteBtn.addEventListener('click', () => openDeleteModal(subject));

    actionsGroup.append(editBtn, deleteBtn);
    actionsCell.appendChild(actionsGroup);

    row.append(nameCell, ratioCell, pctCell, quickLogCell, actionsCell);
    subjectsTbody.appendChild(row);
  });
}

// ============================================================================
// 8. Sidebar Collapse & Mobile Drawer Controls
// ============================================================================

function toggleDesktopSidebar() {
  const collapsed = appShell.classList.toggle('is-sidebar-collapsed');
  sidebarToggleBtn.setAttribute('aria-expanded', String(!collapsed));
  try {
    localStorage.setItem(SIDEBAR_STATE_KEY, String(collapsed));
  } catch {
    // Ignore storage errors
  }
}

function openMobileSidebar() {
  sidebar.classList.add('is-mobile-open');
  sidebarBackdrop.hidden = false;
}

function closeMobileSidebar() {
  sidebar.classList.remove('is-mobile-open');
  sidebarBackdrop.hidden = true;
}

/**
 * Syncs filter tabs UI when changed from either sidebar or table controls.
 */
function setActiveFilter(filterValue) {
  currentFilter = filterValue;
  filterTabs.forEach((tab) => {
    tab.classList.toggle('is-active', tab.dataset.filter === filterValue);
  });
  renderSubjectsTable();
}

// ============================================================================
// 9. Confirmation Modal Functions
// ============================================================================

function openDeleteModal(subject) {
  isClearingAll = false;
  pendingDeleteId = subject.id;
  modalTitleEl.textContent = 'Delete Subject';
  modalMessageEl.textContent = `Are you sure you want to delete "${subject.name}"? This action cannot be undone.`;
  confirmDeleteBtn.textContent = 'Delete';
  deleteModal.hidden = false;
  cancelDeleteBtn.focus();
}

function openClearAllModal() {
  isClearingAll = true;
  pendingDeleteId = null;
  modalTitleEl.textContent = 'Clear All Data';
  modalMessageEl.textContent =
    'Are you sure you want to remove all subjects from Local Storage? This cannot be undone.';
  confirmDeleteBtn.textContent = 'Clear All';
  deleteModal.hidden = false;
  cancelDeleteBtn.focus();
}

function closeDeleteModal() {
  deleteModal.hidden = true;
  pendingDeleteId = null;
  isClearingAll = false;
}

// ============================================================================
// 10. Event Listeners
// ============================================================================

// Sidebar toggle (desktop collapse & mobile drawer)
sidebarToggleBtn.addEventListener('click', toggleDesktopSidebar);
mobileMenuBtn.addEventListener('click', openMobileSidebar);
sidebarBackdrop.addEventListener('click', closeMobileSidebar);

// Sidebar navigation items
sidebarNavItems.forEach((item) => {
  item.addEventListener('click', () => {
    sidebarNavItems.forEach((btn) => btn.classList.remove('is-active'));
    item.classList.add('is-active');

    const target = item.dataset.nav;
    if (target === 'overview') {
      document.getElementById('overview').scrollIntoView({ behavior: 'smooth' });
    } else if (target === 'subjects') {
      setActiveFilter('all');
      document.getElementById('subjects-list-section').scrollIntoView({ behavior: 'smooth' });
    } else if (target === 'add') {
      if (editingSubjectId) {
        exitEditMode();
      }
      subjectForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
      subjectNameInput.focus();
    } else if (target === 'safe') {
      setActiveFilter('safe');
      document.getElementById('subjects-list-section').scrollIntoView({ behavior: 'smooth' });
    } else if (target === 'low') {
      setActiveFilter('low');
      document.getElementById('subjects-list-section').scrollIntoView({ behavior: 'smooth' });
    }

    closeMobileSidebar();
  });
});

// Add / Edit Form Submission
subjectForm.addEventListener('submit', (event) => {
  event.preventDefault();

  const validation = validateSubjectInputs(
    subjectNameInput.value,
    totalClassesInput.value,
    attendedClassesInput.value
  );

  if (!validation.isValid) {
    showFormError(validation.errorMessage);
    return;
  }

  if (editingSubjectId) {
    updateSubject(editingSubjectId, validation.data);
  } else {
    addSubject(validation.data);
    subjectForm.reset();
    clearInputErrors();
    updateFormPreview();
    subjectNameInput.focus();
  }
});

// Live preview updates
totalClassesInput.addEventListener('input', () => {
  clearInputErrors();
  updateFormPreview();
});

attendedClassesInput.addEventListener('input', () => {
  clearInputErrors();
  updateFormPreview();
});

subjectNameInput.addEventListener('input', clearInputErrors);
cancelEditBtn.addEventListener('click', exitEditMode);

// Top Bar "New Subject" animated CTA
focusAddBtn.addEventListener('click', () => {
  if (editingSubjectId) {
    exitEditMode();
  }
  subjectForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
  subjectNameInput.focus();
});

// Search & Filter Controls
searchInput.addEventListener('input', (event) => {
  searchQuery = event.target.value.trim();
  renderSubjectsTable();
});

filterTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    setActiveFilter(tab.dataset.filter || 'all');
  });
});

resetFiltersBtn.addEventListener('click', () => {
  searchQuery = '';
  searchInput.value = '';
  setActiveFilter('all');
});

// Delete Modal controls
cancelDeleteBtn.addEventListener('click', closeDeleteModal);

confirmDeleteBtn.addEventListener('click', () => {
  if (isClearingAll) {
    subjects = [];
    saveSubjectsToStorage();
    exitEditMode();
    renderApp();
  } else if (pendingDeleteId) {
    deleteSubject(pendingDeleteId);
  }
  closeDeleteModal();
});

deleteModal.addEventListener('click', (event) => {
  if (event.target === deleteModal) {
    closeDeleteModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (!deleteModal.hidden) {
      closeDeleteModal();
    } else if (sidebar.classList.contains('is-mobile-open')) {
      closeMobileSidebar();
    }
  }
});

clearAllBtn.addEventListener('click', () => {
  closeMobileSidebar();
  openClearAllModal();
});

// ============================================================================
// 11. Initialize Dashboard
// ============================================================================

restoreSidebarState();
renderApp();
