const state = {
  page: 1,
  pageSize: 8,
  project: "",
  tag: "",
  status: "",
  priority: "",
  overdue: false,
  search: "",
  ordering: "-priority,due_date,-created_at",
  projects: [],
  tags: [],
  editingTaskId: null,
  commentsTaskId: null,
  deletingTaskId: null,
  nextUrl: null,
  prevUrl: null,
};

const priorityLabels = { 1: "Low", 2: "Medium", 3: "High" };

function getCookie(name) {
  const cookies = document.cookie ? document.cookie.split(";") : [];
  for (const cookie of cookies) {
    const trimmed = cookie.trim();
    if (trimmed.startsWith(`${name}=`)) {
      return decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return "";
}

async function apiRequest(url, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const headers = { ...(options.headers || {}) };
  if (method !== "GET" && method !== "HEAD") {
    headers["X-CSRFToken"] = getCookie("csrftoken");
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
  }

  const response = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: "same-origin",
  });

  if (response.status === 204) {
    return null;
  }

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!response.ok) {
    const err = new Error(extractErrorMessage(data) || "Request failed.");
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

function extractErrorMessage(data) {
  if (!data) return "";
  if (typeof data === "string") return data;
  if (data.detail) return data.detail;
  const parts = [];
  for (const [key, val] of Object.entries(data)) {
    const msg = Array.isArray(val) ? val.join(" ") : String(val);
    parts.push(`${key}: ${msg}`);
  }
  return parts.join(" | ");
}

let toastTimer = null;
function showToast(message, type = "success") {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.className = `toast toast-${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 3000);
}

function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function clearEl(el) {
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

async function loadStats() {
  const data = await apiRequest("/api/stats/");
  document.getElementById("stat-total").textContent = data.total;
  document.getElementById("stat-todo").textContent = data.todo;
  document.getElementById("stat-in-progress").textContent = data.in_progress;
  document.getElementById("stat-done").textContent = data.done;
  document.getElementById("stat-overdue").textContent = data.overdue;
}

async function loadProjects() {
  state.projects = await apiRequest("/api/projects/");
  renderProjects();
  renderProjectSelect();
}

function renderProjects() {
  const list = document.getElementById("project-list");
  clearEl(list);

  const allItem = makeEl("li", "nav-item");
  const allBtn = makeEl("button", `nav-item-btn${state.project === "" ? " active" : ""}`);
  allBtn.type = "button";
  const allDot = makeEl("span", "project-dot");
  allDot.style.backgroundColor = "#1d4ed8";
  allBtn.appendChild(allDot);
  allBtn.appendChild(makeEl("span", "nav-item-label", "All tasks"));
  allBtn.addEventListener("click", () => {
    state.project = "";
    state.page = 1;
    document.getElementById("current-view-title").textContent = "All tasks";
    renderProjects();
    loadTasks();
  });
  allItem.appendChild(allBtn);
  list.appendChild(allItem);

  for (const project of state.projects) {
    const li = makeEl("li", "nav-item");
    const isActive = String(project.id) === String(state.project);
    const btn = makeEl("button", `nav-item-btn${isActive ? " active" : ""}`);
    btn.type = "button";

    const dot = makeEl("span", "project-dot");
    dot.style.backgroundColor = project.color || "#2563eb";
    btn.appendChild(dot);
    btn.appendChild(makeEl("span", "nav-item-label", project.name));
    btn.appendChild(makeEl("span", "count-text", String(project.task_count)));

    btn.addEventListener("click", () => {
      state.project = String(project.id);
      state.page = 1;
      document.getElementById("current-view-title").textContent = project.name;
      renderProjects();
      loadTasks();
    });

    const delBtn = makeEl("button", "mini-del-btn", "×");
    delBtn.type = "button";
    delBtn.setAttribute("aria-label", `Delete ${project.name}`);
    delBtn.addEventListener("click", async () => {
      if (!confirm(`Delete project "${project.name}"? Tasks will stay without a project.`)) {
        return;
      }
      try {
        await apiRequest(`/api/projects/${project.id}/`, { method: "DELETE" });
        if (String(state.project) === String(project.id)) {
          state.project = "";
          document.getElementById("current-view-title").textContent = "All tasks";
        }
        showToast("Project deleted");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    li.appendChild(btn);
    li.appendChild(delBtn);
    list.appendChild(li);
  }
}

function renderProjectSelect() {
  const select = document.getElementById("task-project");
  const current = select.value;
  clearEl(select);
  select.appendChild(new Option("No project", ""));
  for (const project of state.projects) {
    select.appendChild(new Option(project.name, String(project.id)));
  }
  select.value = current;
}

async function loadTags() {
  state.tags = await apiRequest("/api/tags/");
  renderTags();
  renderTagsPicker([]);
}

function renderTags() {
  const box = document.getElementById("tag-list");
  clearEl(box);

  if (!state.tags.length) {
    box.appendChild(makeEl("span", "count-text", "No tags yet"));
    return;
  }

  for (const tag of state.tags) {
    const isActive = String(tag.id) === String(state.tag);
    const wrap = makeEl("span", `tag-filter-wrap${isActive ? " active" : ""}`);
    const btn = makeEl("button", "tag-filter-btn");
    btn.type = "button";
    const dot = makeEl("span", "project-dot");
    dot.style.backgroundColor = tag.color || "#3b82f6";
    btn.appendChild(dot);
    btn.appendChild(makeEl("span", "", tag.name));
    btn.addEventListener("click", () => {
      state.tag = isActive ? "" : String(tag.id);
      state.page = 1;
      renderTags();
      loadTasks();
    });

    const delBtn = makeEl("button", "tag-remove-btn", "×");
    delBtn.type = "button";
    delBtn.setAttribute("aria-label", `Delete tag ${tag.name}`);
    delBtn.addEventListener("click", async () => {
      if (!confirm(`Delete tag "${tag.name}"?`)) return;
      try {
        await apiRequest(`/api/tags/${tag.id}/`, { method: "DELETE" });
        if (String(state.tag) === String(tag.id)) {
          state.tag = "";
        }
        showToast("Tag deleted");
        await refreshAll();
      } catch (err) {
        showToast(err.message, "error");
      }
    });

    wrap.appendChild(btn);
    wrap.appendChild(delBtn);
    box.appendChild(wrap);
  }
}

function renderTagsPicker(selectedIds) {
  const picker = document.getElementById("task-tags-picker");
  clearEl(picker);
  const selected = new Set((selectedIds || []).map(String));

  if (!state.tags.length) {
    picker.appendChild(makeEl("span", "count-text", "Create tags in the sidebar to assign them here."));
    return;
  }

  for (const tag of state.tags) {
    const label = makeEl("label", "tag-check");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = String(tag.id);
    checkbox.checked = selected.has(String(tag.id));
    label.appendChild(checkbox);
    label.appendChild(makeEl("span", "", tag.name));
    picker.appendChild(label);
  }
}

function buildTaskQuery() {
  const params = new URLSearchParams();
  params.set("page", String(state.page));
  if (state.project) params.set("project", state.project);
  if (state.tag) params.set("tags", state.tag);
  if (state.status) params.set("status", state.status);
  if (state.priority) params.set("priority", state.priority);
  if (state.overdue) params.set("overdue", "true");
  if (state.search.trim()) params.set("search", state.search.trim());
  if (state.ordering) params.set("ordering", state.ordering);
  return `/api/tasks/?${params.toString()}`;
}

async function loadTasks() {
  const list = document.getElementById("task-list");
  const stateBox = document.getElementById("task-state");
  const pagination = document.getElementById("pagination");

  clearEl(list);
  pagination.classList.add("hidden");
  clearEl(stateBox);
  stateBox.appendChild(makeEl("p", "", "Loading tasks..."));
  stateBox.classList.remove("hidden");

  try {
    const data = await apiRequest(buildTaskQuery());
    state.nextUrl = data.next;
    state.prevUrl = data.previous;

    if (!data.results.length) {
      clearEl(stateBox);
      stateBox.appendChild(makeEl("p", "", "No tasks match your filters"));
      const clearBtn = makeEl("button", "btn btn-secondary btn-sm", "Clear filters");
      clearBtn.type = "button";
      clearBtn.addEventListener("click", clearFilters);
      stateBox.appendChild(clearBtn);
      return;
    }

    stateBox.classList.add("hidden");
    for (const task of data.results) {
      list.appendChild(renderTaskRow(task));
    }

    const totalPages = Math.max(1, Math.ceil(data.count / state.pageSize));
    document.getElementById("page-info").textContent = `Page ${state.page} of ${totalPages} (${data.count} tasks)`;
    document.getElementById("prev-page-btn").disabled = !data.previous;
    document.getElementById("next-page-btn").disabled = !data.next;
    pagination.classList.remove("hidden");
  } catch (err) {
    clearEl(stateBox);
    stateBox.appendChild(makeEl("p", "field-error", err.message));
  }
}

function renderTaskRow(task) {
  const row = makeEl("article", `task-row${task.status === "done" ? " task-row-done" : ""}`);
  const main = makeEl("div", "task-main");

  const titleLine = makeEl("div", "task-title-line");
  titleLine.appendChild(makeEl("h3", "task-title", task.title));
  if (task.is_overdue) {
    titleLine.appendChild(makeEl("span", "due-overdue", "Overdue"));
  }
  main.appendChild(titleLine);

  if (task.description) {
    main.appendChild(makeEl("p", "task-desc", task.description));
  }

  const meta = makeEl("div", "task-meta");
  if (task.project_name) {
    const projectSpan = makeEl("span", "meta-item");
    const dot = makeEl("span", "project-dot");
    dot.style.backgroundColor = task.project_color || "#2563eb";
    projectSpan.appendChild(dot);
    projectSpan.appendChild(makeEl("span", "", task.project_name));
    meta.appendChild(projectSpan);
  }

  const prioritySpan = makeEl("span", `priority-text priority-${task.priority}`, `${priorityLabels[task.priority] || "Medium"} priority`);
  meta.appendChild(prioritySpan);

  if (task.due_date) {
    meta.appendChild(makeEl("span", "due-normal", `Due ${task.due_date}`));
  }

  for (const tag of task.tag_details || []) {
    meta.appendChild(makeEl("span", "tag-pill", tag.name));
  }
  main.appendChild(meta);

  const actions = makeEl("div", "task-actions");
  const statusSelect = makeEl("select", "status-select");
  statusSelect.setAttribute("aria-label", `Status for ${task.title}`);
  statusSelect.appendChild(new Option("To do", "todo"));
  statusSelect.appendChild(new Option("In progress", "in_progress"));
  statusSelect.appendChild(new Option("Done", "done"));
  statusSelect.value = task.status;
  statusSelect.addEventListener("change", async () => {
    statusSelect.disabled = true;
    try {
      await apiRequest(`/api/tasks/${task.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ status: statusSelect.value }),
      });
      showToast("Status updated");
      await refreshAll();
    } catch (err) {
      showToast(err.message, "error");
      statusSelect.value = task.status;
    } finally {
      statusSelect.disabled = false;
    }
  });

  const commentsBtn = makeEl("button", "btn btn-secondary btn-sm", "Comments");
  commentsBtn.type = "button";
  commentsBtn.addEventListener("click", () => openCommentsModal(task));

  const editBtn = makeEl("button", "btn btn-secondary btn-sm", "Edit");
  editBtn.type = "button";
  editBtn.addEventListener("click", () => openTaskModal(task));

  const deleteBtn = makeEl("button", "btn btn-danger-ghost btn-sm", "Delete");
  deleteBtn.type = "button";
  deleteBtn.addEventListener("click", () => openDeleteModal(task));

  actions.appendChild(statusSelect);
  actions.appendChild(commentsBtn);
  actions.appendChild(editBtn);
  actions.appendChild(deleteBtn);

  row.appendChild(main);
  row.appendChild(actions);
  return row;
}

function clearTaskFormErrors() {
  const general = document.getElementById("task-form-error");
  general.textContent = "";
  general.classList.add("hidden");
  for (const field of ["title", "description", "project", "due_date", "tags"]) {
    const el = document.getElementById(`error-${field}`);
    if (el) el.textContent = "";
  }
}

function openTaskModal(task = null) {
  clearTaskFormErrors();
  state.editingTaskId = task ? task.id : null;
  document.getElementById("task-modal-title").textContent = task ? "Edit task" : "New task";
  document.getElementById("task-title").value = task ? task.title : "";
  document.getElementById("task-description").value = task ? task.description : "";
  document.getElementById("task-project").value = task && task.project ? String(task.project) : state.project;
  document.getElementById("task-due-date").value = task && task.due_date ? task.due_date : "";
  document.getElementById("task-status").value = task ? task.status : "todo";
  document.getElementById("task-priority").value = task ? String(task.priority) : "2";
  renderTagsPicker(task ? task.tags : []);
  document.getElementById("task-modal").classList.remove("hidden");
  document.getElementById("task-title").focus();
}

function closeTaskModal() {
  document.getElementById("task-modal").classList.add("hidden");
  state.editingTaskId = null;
}

async function handleTaskSubmit(event) {
  event.preventDefault();
  clearTaskFormErrors();

  const submitBtn = document.getElementById("save-task-btn");
  submitBtn.disabled = true;

  const selectedTags = Array.from(
    document.querySelectorAll("#task-tags-picker input:checked")
  ).map((input) => Number(input.value));

  const payload = {
    title: document.getElementById("task-title").value,
    description: document.getElementById("task-description").value,
    project: document.getElementById("task-project").value ? Number(document.getElementById("task-project").value) : null,
    due_date: document.getElementById("task-due-date").value || null,
    status: document.getElementById("task-status").value,
    priority: Number(document.getElementById("task-priority").value),
    tags: selectedTags,
  };

  const isEditing = Boolean(state.editingTaskId);
  const url = isEditing ? `/api/tasks/${state.editingTaskId}/` : "/api/tasks/";
  const method = isEditing ? "PATCH" : "POST";

  try {
    await apiRequest(url, { method, body: JSON.stringify(payload) });
    closeTaskModal();
    showToast(isEditing ? "Task updated" : "Task created");
    await refreshAll();
  } catch (err) {
    if (err.data && typeof err.data === "object") {
      let matchedField = false;
      for (const [key, val] of Object.entries(err.data)) {
        const el = document.getElementById(`error-${key}`);
        if (el) {
          el.textContent = Array.isArray(val) ? val.join(" ") : String(val);
          matchedField = true;
        }
      }
      if (!matchedField) {
        const general = document.getElementById("task-form-error");
        general.textContent = err.message;
        general.classList.remove("hidden");
      }
    } else {
      const general = document.getElementById("task-form-error");
      general.textContent = err.message;
      general.classList.remove("hidden");
    }
  } finally {
    submitBtn.disabled = false;
  }
}

async function openCommentsModal(task) {
  state.commentsTaskId = task.id;
  document.getElementById("comments-task-title").textContent = task.title;
  document.getElementById("comment-body").value = "";
  document.getElementById("comment-error").textContent = "";
  document.getElementById("comments-modal").classList.remove("hidden");
  await loadComments(task.id);
}

function closeCommentsModal() {
  document.getElementById("comments-modal").classList.add("hidden");
  state.commentsTaskId = null;
}

async function loadComments(taskId) {
  const list = document.getElementById("comments-list");
  clearEl(list);
  list.appendChild(makeEl("p", "count-text", "Loading comments..."));
  try {
    const comments = await apiRequest(`/api/tasks/${taskId}/comments/`);
    clearEl(list);
    if (!comments.length) {
      list.appendChild(makeEl("p", "count-text", "No comments yet"));
      return;
    }
    for (const comment of comments) {
      const item = makeEl("div", "comment-item");
      const meta = makeEl("div", "comment-meta");
      meta.appendChild(makeEl("span", "", comment.author));
      meta.appendChild(makeEl("span", "", new Date(comment.created_at).toLocaleString()));
      item.appendChild(meta);
      item.appendChild(makeEl("p", "comment-body", comment.body));
      list.appendChild(item);
    }
  } catch (err) {
    clearEl(list);
    list.appendChild(makeEl("p", "field-error", err.message));
  }
}

async function handleCommentSubmit(event) {
  event.preventDefault();
  if (!state.commentsTaskId) return;

  const btn = document.getElementById("comment-submit-btn");
  const errorEl = document.getElementById("comment-error");
  errorEl.textContent = "";
  btn.disabled = true;

  try {
    await apiRequest(`/api/tasks/${state.commentsTaskId}/comments/`, {
      method: "POST",
      body: JSON.stringify({ body: document.getElementById("comment-body").value }),
    });
    document.getElementById("comment-body").value = "";
    showToast("Comment added");
    await loadComments(state.commentsTaskId);
  } catch (err) {
    errorEl.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
}

function openDeleteModal(task) {
  state.deletingTaskId = task.id;
  document.getElementById("delete-modal-text").textContent = `Delete "${task.title}"? This cannot be undone.`;
  document.getElementById("delete-modal").classList.remove("hidden");
}

function closeDeleteModal() {
  document.getElementById("delete-modal").classList.add("hidden");
  state.deletingTaskId = null;
}

async function confirmDeleteTask() {
  if (!state.deletingTaskId) return;
  const btn = document.getElementById("confirm-delete-btn");
  btn.disabled = true;
  try {
    await apiRequest(`/api/tasks/${state.deletingTaskId}/`, { method: "DELETE" });
    closeDeleteModal();
    showToast("Task deleted");
    if (state.page > 1 && document.querySelectorAll(".task-row").length === 1) {
      state.page -= 1;
    }
    await refreshAll();
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    btn.disabled = false;
  }
}

function clearFilters() {
  state.project = "";
  state.tag = "";
  state.status = "";
  state.priority = "";
  state.overdue = false;
  state.search = "";
  state.ordering = "-priority,due_date,-created_at";
  state.page = 1;

  document.getElementById("current-view-title").textContent = "All tasks";
  document.getElementById("search-input").value = "";
  document.getElementById("status-filter").value = "";
  document.getElementById("priority-filter").value = "";
  document.getElementById("overdue-filter").checked = false;
  document.getElementById("sort-select").value = state.ordering;

  renderProjects();
  renderTags();
  loadTasks();
}

async function refreshAll() {
  await Promise.all([loadStats(), loadProjects(), loadTags(), loadTasks()]);
}

function bindEvents() {
  document.getElementById("new-task-btn").addEventListener("click", () => openTaskModal());
  document.getElementById("close-task-modal").addEventListener("click", closeTaskModal);
  document.getElementById("cancel-task-modal").addEventListener("click", closeTaskModal);
  document.getElementById("task-form").addEventListener("submit", handleTaskSubmit);

  document.getElementById("close-comments-modal").addEventListener("click", closeCommentsModal);
  document.getElementById("comment-form").addEventListener("submit", handleCommentSubmit);

  document.getElementById("close-delete-modal").addEventListener("click", closeDeleteModal);
  document.getElementById("cancel-delete-btn").addEventListener("click", closeDeleteModal);
  document.getElementById("confirm-delete-btn").addEventListener("click", confirmDeleteTask);

  let searchTimer = null;
  document.getElementById("search-input").addEventListener("input", (event) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = event.target.value;
      state.page = 1;
      loadTasks();
    }, 300);
  });

  document.getElementById("status-filter").addEventListener("change", (event) => {
    state.status = event.target.value;
    state.page = 1;
    loadTasks();
  });

  document.getElementById("priority-filter").addEventListener("change", (event) => {
    state.priority = event.target.value;
    state.page = 1;
    loadTasks();
  });

  document.getElementById("overdue-filter").addEventListener("change", (event) => {
    state.overdue = event.target.checked;
    state.page = 1;
    loadTasks();
  });

  document.getElementById("sort-select").addEventListener("change", (event) => {
    state.ordering = event.target.value;
    state.page = 1;
    loadTasks();
  });

  document.getElementById("clear-filters-btn").addEventListener("click", clearFilters);

  document.getElementById("prev-page-btn").addEventListener("click", () => {
    if (state.prevUrl && state.page > 1) {
      state.page -= 1;
      loadTasks();
    }
  });

  document.getElementById("next-page-btn").addEventListener("click", () => {
    if (state.nextUrl) {
      state.page += 1;
      loadTasks();
    }
  });

  document.getElementById("toggle-project-form").addEventListener("click", () => {
    document.getElementById("project-form").classList.toggle("hidden");
    document.getElementById("project-name-input").focus();
  });

  document.getElementById("project-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const errorEl = document.getElementById("project-form-error");
    const btn = document.getElementById("project-submit-btn");
    errorEl.textContent = "";
    btn.disabled = true;
    try {
      await apiRequest("/api/projects/", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("project-name-input").value,
          color: document.getElementById("project-color-input").value,
        }),
      });
      document.getElementById("project-name-input").value = "";
      document.getElementById("project-form").classList.add("hidden");
      showToast("Project added");
      await loadProjects();
    } catch (err) {
      errorEl.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("toggle-tag-form").addEventListener("click", () => {
    document.getElementById("tag-form").classList.toggle("hidden");
    document.getElementById("tag-name-input").focus();
  });

  document.getElementById("tag-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const errorEl = document.getElementById("tag-form-error");
    const btn = document.getElementById("tag-submit-btn");
    errorEl.textContent = "";
    btn.disabled = true;
    try {
      await apiRequest("/api/tags/", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("tag-name-input").value,
          color: document.getElementById("tag-color-input").value,
        }),
      });
      document.getElementById("tag-name-input").value = "";
      document.getElementById("tag-form").classList.add("hidden");
      showToast("Tag added");
      await loadTags();
    } catch (err) {
      errorEl.textContent = err.message;
    } finally {
      btn.disabled = false;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeTaskModal();
      closeCommentsModal();
      closeDeleteModal();
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  bindEvents();
  refreshAll().catch((err) => showToast(err.message, "error"));
});
