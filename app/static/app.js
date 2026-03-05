const Kanban = (() => {
  const api = async (url, opts={}) => {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      ...opts
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || data.error || `HTTP ${res.status}`);
    return data;
  };

  const state = { columns: [] };

  const prioClass = (p) => ({
    low: "task-prio-low",
    medium: "task-prio-medium",
    high: "task-prio-high",
    critical: "task-prio-critical"
  }[p] || "task-prio-medium");

  const escapeHtml = (s) =>
    String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

  const render = () => {
    const board = document.getElementById("board");
    board.innerHTML = "";

    state.columns.forEach(col => {
      const colEl = document.createElement("div");
      colEl.className = `card kanban-col ${col.wip_exceeded ? "wip-exceeded" : ""}`;

      const header = document.createElement("div");
      header.className = "card-header kanban-col-header";
      header.innerHTML = `
        <div class="fw-semibold">${col.name}</div>
        <div class="badge text-bg-secondary" style="font-size:12px;">
          ${col.count}${col.wip_limit != null ? " / " + col.wip_limit : ""}
        </div>
      `;

      const body = document.createElement("div");
      body.className = "card-body p-2";

      const list = document.createElement("div");
      list.className = "d-flex flex-column gap-2 kanban-list";
      list.dataset.columnId = col.id;

      col.tasks.forEach(t => {
        const card = document.createElement("div");
        card.className = `card task-card ${prioClass(t.priority)}`;
        card.dataset.taskId = t.id;
        card.innerHTML = `
          <div class="card-body py-2">
            <div class="d-flex justify-content-between gap-2">
              <div class="fw-semibold">${escapeHtml(t.title)}</div>
              <div class="text-muted small">#${t.id}</div>
            </div>
            <div class="text-muted small">
              ${t.assignee ? "@" + t.assignee.username : "unassigned"}
              ${t.due_date ? " · due " + t.due_date : ""}
            </div>
            <div class="mt-2 d-flex gap-2 flex-wrap">
              <button class="btn btn-outline-primary btn-sm" onclick="Kanban.edit(${t.id})">Edit</button>
              <button class="btn btn-outline-secondary btn-sm" onclick="Kanban.archive(${t.id})">Archive</button>
              <button class="btn btn-outline-danger btn-sm" onclick="Kanban.remove(${t.id})">Delete</button>
            </div>
          </div>
        `;
        list.appendChild(card);
      });

      body.appendChild(list);
      colEl.appendChild(header);
      colEl.appendChild(body);
      board.appendChild(colEl);
    });

    document.querySelectorAll(".kanban-list").forEach(listEl => {
      new Sortable(listEl, {
        group: "kanban",
        animation: 150,
        onEnd: async (evt) => {
          const toColId = parseInt(evt.to.dataset.columnId, 10);
          const ordered = Array.from(evt.to.querySelectorAll("[data-task-id]"))
            .map(el => parseInt(el.dataset.taskId, 10));
          const taskId = parseInt(evt.item.dataset.taskId, 10);

          try {
            await api(`/api/tasks/${taskId}/move`, {
              method: "POST",
              body: JSON.stringify({ to_column_id: toColId, ordered_task_ids: ordered })
            });
            await reload();
          } catch (e) {
            alert(e.message);
            await reload();
          }
        }
      });
    });
  };

  const reload = async () => {
    const q = document.getElementById("q")?.value || "";
    const priority = document.getElementById("priority")?.value || "";
    const tag = document.getElementById("tag")?.value || "";
    const params = new URLSearchParams({ q, priority, tag });
    state.columns = await api(`/api/board?${params.toString()}`, { method: "GET" });
    render();
  };

  const createTask = async () => {
    const title = document.getElementById("newTitle").value.trim();
    const column_id = parseInt(document.getElementById("newColumn").value, 10);
    if (!title) return;
    await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({ title, column_id, priority: "medium", task_type: "feature", tags: [] })
    });
    document.getElementById("newTitle").value = "";
    await reload();
  };

  const edit = async (id) => {
    const title = prompt("Новый заголовок:");
    if (title == null) return;
    await api(`/api/tasks/${id}`, { method: "PUT", body: JSON.stringify({ title }) });
    await reload();
  };

  const remove = async (id) => {
    if (!confirm("Удалить задачу?")) return;
    await api(`/api/tasks/${id}`, { method: "DELETE" });
    await reload();
  };

  const archive = async (id) => {
    await api(`/api/tasks/${id}/archive`, { method: "POST" });
    await reload();
  };

  const unarchive = async (id) => {
    await api(`/api/tasks/${id}/unarchive`, { method: "POST" });
    location.reload();
  };

  return { reload, createTask, edit, remove, archive, unarchive };
})();

document.addEventListener("DOMContentLoaded", () => Kanban.reload());
