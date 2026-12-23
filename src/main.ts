import "../Css/style.css";

type TaskStatus = "todo" | "in-progress" | "completed";
type TaskPriority = "low" | "medium" | "high";

interface Task {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  dueDate: string;
  status: TaskStatus;
  createdAt: string;
}

const storageKey = "kanban-tasks";
const cleanupKey = "kanban-clean-start-v1";

try {
  if (localStorage.getItem(cleanupKey) !== "done") {
    localStorage.removeItem(storageKey);
    localStorage.setItem(cleanupKey, "done");
  }
} catch {}

const title = document.getElementById("task-title") as HTMLInputElement;
const description = document.getElementById(
  "task-description",
) as HTMLTextAreaElement;
const priority = document.getElementById("task-priority") as HTMLSelectElement;
const dueDate = document.getElementById("task-due-date") as HTMLInputElement;
const overlay = document.getElementById("modal-overlay") as HTMLDivElement;
const form = document.getElementById("task-form") as HTMLFormElement;
const toast = document.getElementById("toast-message") as HTMLDivElement;
const board = document.getElementById("board") as HTMLElement;
const charCount = document.getElementById("char-count") as HTMLElement;
const titleError = document.getElementById("title-error") as HTMLElement;
const dateError = document.getElementById("date-error") as HTMLElement;
const modalTitle = document.getElementById("modal-title") as HTMLElement;

let tasks: Task[] = getTasks();
let toastTimer: number | undefined;
let draggedId: string | null = null;
let editingId: string | null = null;

function isStatus(value: unknown): value is TaskStatus {
  return value === "todo" || value === "in-progress" || value === "completed";
}

function isPriority(value: unknown): value is TaskPriority {
  return value === "low" || value === "medium" || value === "high";
}

function isTask(value: unknown): value is Task {
  if (!value || typeof value !== "object") {
    return false;
  }

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.description === "string" &&
    isStatus(item.status) &&
    isPriority(item.priority) &&
    typeof item.dueDate === "string" &&
    typeof item.createdAt === "string"
  );
}

function getTasks(): Task[] {
  try {
    const saved = localStorage.getItem(storageKey);

    if (!saved) {
      return [];
    }

    const data: unknown = JSON.parse(saved);

    return Array.isArray(data) ? data.filter(isTask) : [];
  } catch {
    return [];
  }
}

function saveTasks(): void {
  localStorage.setItem(storageKey, JSON.stringify(tasks));
}

function renderBoard(): void {
  const columns: { status: TaskStatus; listId: string; countId: string }[] = [
    {
      status: "todo",
      listId: "todo-list",
      countId: "todo-count",
    },
    {
      status: "in-progress",
      listId: "progress-list",
      countId: "progress-count",
    },
    {
      status: "completed",
      listId: "completed-list",
      countId: "completed-count",
    },
  ];

  columns.forEach((column) => {
    const list = document.getElementById(column.listId) as HTMLElement;
    const count = document.getElementById(column.countId) as HTMLElement;
    const group = tasks.filter((task) => task.status === column.status);

    count.textContent = `${group.length} ${group.length === 1 ? "task" : "tasks"}`;

    list.innerHTML = group.length
      ? group.map(makeCard).join("")
      : '<div class="empty-state"><i class="fa-solid fa-folder-open"></i><strong>No tasks yet</strong><span>Click + to add one</span></div>';
  });
}

function makeCard(task: Task): string {
  const number = String(tasks.indexOf(task) + 1).padStart(3, "0");
  const priorityName =
    task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
  let buttons = "";

  if (task.status === "todo") {
    buttons = `<button class="status-action action-progress" data-action="in-progress" data-id="${task.id}"><i class="fa-solid fa-play"></i> Start</button><button class="status-action action-done" data-action="completed" data-id="${task.id}"><i class="fa-solid fa-check"></i> Complete</button>`;
  } else if (task.status === "in-progress") {
    buttons = `<button class="status-action" data-action="todo" data-id="${task.id}"><i class="fa-solid fa-rotate-left"></i> To Do</button><button class="status-action action-done" data-action="completed" data-id="${task.id}"><i class="fa-solid fa-check"></i> Complete</button>`;
  } else {
    buttons = `<button class="status-action" data-action="todo" data-id="${task.id}"><i class="fa-solid fa-rotate-left"></i> To Do</button><button class="status-action action-progress" data-action="in-progress" data-id="${task.id}"><i class="fa-solid fa-play"></i> Start</button>`;
  }

  return `<article class="task-card ${task.status === "completed" ? "is-completed" : ""}" draggable="true" tabindex="0" data-id="${task.id}">
    <div class="task-card-top">
      <span class="task-number"><i class="task-dot"></i> #${number}</span>
      <div class="card-tools">
        <button class="card-tool edit-task" type="button" data-card-action="edit" data-id="${task.id}" aria-label="Edit task" title="Edit task"><i class="fa-solid fa-pen"></i></button>
        <button class="card-tool delete-task" type="button" data-card-action="delete" data-id="${task.id}" aria-label="Delete task" title="Delete task"><i class="fa-solid fa-trash-can"></i></button>
      </div>
    </div>
    <h3 class="task-title">${escapeText(task.title)}</h3>
    ${task.description ? `<p class="task-description">${escapeText(task.description)}</p>` : ""}
    <div class="task-tags"><span class="priority-badge priority-${task.priority}">${priorityName}</span>${task.status === "completed" ? '<span class="status-badge">✓ DONE</span>' : ""}</div>
    <div class="task-meta"><span><i class="fa-regular fa-clock"></i> Just now</span>${task.dueDate ? `<span><i class="fa-regular fa-calendar"></i> ${formatDate(task.dueDate)}</span>` : ""}</div>
    <div class="task-actions">${buttons}</div>
  </article>`;
}

function escapeText(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char: string) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[char] ?? char,
  );
}

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function openModal(task?: Task): void {
  editingId = task?.id ?? null;

  form.reset();

  titleError.textContent = "";
  dateError.textContent = "";

  title.classList.remove("has-error");
  dueDate.classList.remove("has-error");

  if (task) {
    title.value = task.title;
    description.value = task.description;
    priority.value = task.priority;
    dueDate.value = task.dueDate;
    modalTitle.textContent = "Edit Task";
    form.querySelector<HTMLButtonElement>('button[type="submit"]')!.innerHTML =
      '<i class="fa-solid fa-floppy-disk"></i> Save Changes';
  } else {
    modalTitle.textContent = "Create New Task";
    form.querySelector<HTMLButtonElement>('button[type="submit"]')!.innerHTML =
      '<i class="fa-solid fa-plus"></i> Add Task';
  }

  charCount.textContent = `${description.value.length}/500`;

  overlay.classList.remove("is-hidden");

  document.body.style.overflow = "hidden";

  title.focus();
}

function closeModal(): void {
  overlay.classList.add("is-hidden");

  document.body.style.overflow = "";

  editingId = null;
}

function showToast(message: string): void {
  toast.textContent = message;

  toast.classList.add("is-visible");

  window.clearTimeout(toastTimer);

  toastTimer = window.setTimeout(
    () => toast.classList.remove("is-visible"),
    2600,
  );
}

function handleSubmit(event: SubmitEvent): void {
  event.preventDefault();

  const taskTitle = title.value.trim();

  titleError.textContent = "";
  dateError.textContent = "";

  title.classList.remove("has-error");
  dueDate.classList.remove("has-error");

  if (!taskTitle) {
    titleError.textContent = "Task title is required";
    title.classList.add("has-error");
    title.focus();
    return;
  }

  if (taskTitle.length < 3) {
    titleError.textContent = "Task title must be at least 3 characters";
    title.classList.add("has-error");
    title.focus();
    return;
  }

  if (dueDate.value) {
    const selected = new Date(`${dueDate.value}T00:00:00`);
    const today = new Date();

    today.setHours(0, 0, 0, 0);

    if (selected < today) {
      dateError.textContent = "Please choose today or a future date";
      dueDate.classList.add("has-error");
      return;
    }
  }

  const values = {
    title: taskTitle,
    description: description.value.trim(),
    priority: priority.value as TaskPriority,
    dueDate: dueDate.value,
  };

  if (editingId) {
    tasks = tasks.map((task) =>
      task.id === editingId ? { ...task, ...values } : task,
    );

    showToast("Task updated successfully!");
  } else {
    tasks.push({
      id: crypto.randomUUID(),
      ...values,
      status: "todo",
      createdAt: new Date().toISOString(),
    });

    showToast("Task added successfully!");
  }

  saveTasks();
  renderBoard();
  closeModal();
}

function updateStatus(id: string, status: TaskStatus): void {
  tasks = tasks.map((task) => (task.id === id ? { ...task, status } : task));

  saveTasks();
  renderBoard();
}

function deleteTask(id: string): void {
  if (!window.confirm("Are you sure you want to delete this task?")) {
    return;
  }

  tasks = tasks.filter((task) => task.id !== id);

  saveTasks();
  renderBoard();
  showToast("Task deleted successfully!");
}

(document.getElementById("add-task-btn") as HTMLButtonElement).addEventListener(
  "click",
  () => openModal(),
);
(
  document.getElementById("close-modal-btn") as HTMLButtonElement
).addEventListener("click", closeModal);
(document.getElementById("cancel-btn") as HTMLButtonElement).addEventListener(
  "click",
  closeModal,
);

overlay.addEventListener("click", (event: MouseEvent) => {
  if (event.target === overlay) {
    closeModal();
  }
});

document.addEventListener("keydown", (event: KeyboardEvent) => {
  if (event.key === "Escape" && !overlay.classList.contains("is-hidden")) {
    closeModal();
  }
});

description.addEventListener("input", () => {
  charCount.textContent = `${description.value.length}/500`;
});

title.addEventListener("input", () => {
  titleError.textContent = "";
  title.classList.remove("has-error");
});

dueDate.addEventListener("input", () => {
  dateError.textContent = "";
  dueDate.classList.remove("has-error");
});

form.addEventListener("submit", handleSubmit);

board.addEventListener("click", (event: MouseEvent) => {
  const target = event.target;

  if (!(target instanceof Element)) {
    return;
  }

  const tool = target.closest<HTMLButtonElement>("button[data-card-action]");

  if (tool) {
    const id = tool.dataset.id;
    const task = tasks.find((item) => item.id === id);

    if (!id || !task) {
      return;
    }

    if (tool.dataset.cardAction === "edit") {
      openModal(task);
    }

    if (tool.dataset.cardAction === "delete") {
      deleteTask(id);
    }

    return;
  }

  const btn = target.closest<HTMLButtonElement>("button[data-action]");

  if (!btn) {
    return;
  }

  const id = btn.dataset.id;
  const action = btn.dataset.action;

  if (id && isStatus(action)) {
    updateStatus(id, action);
  }
});

board.addEventListener("dblclick", (event: MouseEvent) => {
  const target = event.target;

  if (!(target instanceof Element)) {
    return;
  }

  const card = target.closest<HTMLElement>(".task-card");

  if (!card) {
    return;
  }

  const task = tasks.find((item) => item.id === card.dataset.id);

  if (task) {
    openModal(task);
  }
});

board.addEventListener("keydown", (event: KeyboardEvent) => {
  const target = event.target;

  if (!(target instanceof HTMLElement) || !target.matches(".task-card")) {
    return;
  }

  if (event.key === "Delete" && target.dataset.id) {
    deleteTask(target.dataset.id);
  }
});

board.addEventListener("dragstart", (event: DragEvent) => {
  const target = event.target;

  if (!(target instanceof Element)) {
    return;
  }

  const card = target.closest<HTMLElement>(".task-card");

  if (!card?.dataset.id) {
    return;
  }

  draggedId = card.dataset.id;

  event.dataTransfer?.setData("text/plain", draggedId);
});

board.addEventListener("dragover", (event: DragEvent) => {
  const target = event.target;

  if (target instanceof Element && target.closest(".kanban-column")) {
    event.preventDefault();
  }
});

board.addEventListener("drop", (event: DragEvent) => {
  const target = event.target;

  if (!(target instanceof Element)) {
    return;
  }

  const column = target.closest<HTMLElement>(".kanban-column");
  const status = column?.dataset.status;

  if (!column || !draggedId || !isStatus(status)) {
    return;
  }

  event.preventDefault();

  updateStatus(draggedId, status);

  draggedId = null;
});

renderBoard();
