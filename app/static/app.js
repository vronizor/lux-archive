(() => {
  const root = document.documentElement;
  const dark = matchMedia("(prefers-color-scheme: dark)");
  const lamp = document.getElementById("lamp");
  const mode = () => root.dataset.theme || (dark.matches ? "dark" : "light");
  const paintLamp = () => {
    if (!lamp) return;
    const m = mode();
    lamp.querySelector(".lamp-label").textContent = m === "dark" ? "Darkroom" : "Light table";
    lamp.title = m === "dark" ? "Switch on the light table" : "Go to the darkroom";
  };
  lamp?.addEventListener("click", () => {
    const next = mode() === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("lux-theme", next); } catch (e) {}
    paintLamp();
  });
  dark.addEventListener?.("change", paintLamp);
  paintLamp();

  const ranges = document.querySelectorAll("[data-range]");
  const showRange = (key) => {
    if (!document.querySelector(`[data-chart="${key}"]`)) return;
    ranges.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.range === key)));
    document.querySelectorAll("[data-chart]").forEach((c) => { c.hidden = c.dataset.chart !== key; });
  };
  ranges.forEach((b) => b.addEventListener("click", () => {
    showRange(b.dataset.range);
    try { localStorage.setItem("lux-range", b.dataset.range); } catch (e) {}
  }));
  try { const saved = localStorage.getItem("lux-range"); if (saved) showRange(saved); } catch (e) {}

  const LABELS = { done: "done", todo: "to do", part: "sheet missing" };
  const nextState = (stage, state) => {
    if (stage === "picked") return { todo: "skip", skip: "todo" }[state];
    return state === "done" ? "todo" : "done";
  };
  const asValue = (state) => (state === "todo" ? false : state);
  const toScans = (id) => {
    if (document.body.dataset.page === "roll") {
      const picks = document.getElementById("picks");
      document.getElementById("scans")?.scrollIntoView({ behavior: "smooth", block: "start" });
      picks?.focus({ preventScroll: true });
    } else {
      location.href = `/rolls/${id}#scans`;
    }
  };

  const paint = (data) => {
    document.querySelectorAll(`[data-roll="${data.id}"]`).forEach((box) => {
      box.querySelectorAll("[data-stage]").forEach((btn) => {
        const st = data.stages[btn.dataset.stage];
        btn.classList.remove("done", "todo", "skip", "part", "busy");
        btn.classList.add(st);
        btn.dataset.state = st;
        const label = btn.querySelector(".state");
        if (label) label.textContent = btn.dataset.stage === "picked" ? data.scans : LABELS[st];
        if (btn.dataset.stage === "picked") btn.title = `Scans: ${data.scans}`;
        btn.setAttribute("aria-label", `${btn.dataset.stage}: ${st}`);
      });
      box.closest("tr")?.classList.toggle("done", data.done);
    });
    document.querySelectorAll(`[data-roll="${data.id}"]`).forEach((box) => {
      const cell = box.closest("tr")?.querySelector(".where");
      if (cell) cell.textContent = data.where;
    });
    document.querySelectorAll(`form[data-for="${data.id}"]`).forEach((form) => {
      if (data.stages.filed !== "done") {
        form.querySelectorAll("[name=binder], [name=sleeve]").forEach((i) => (i.value = ""));
        form.querySelectorAll("[name=sleeves]").forEach((i) => (i.checked = false));
      }
      form.querySelectorAll("[data-mirror]").forEach((cb) => (cb.checked = data.stages[cb.dataset.mirror] === "done"));
      form.querySelectorAll("[data-mirror-was]").forEach((h) => (h.value = data.stages[h.dataset.mirrorWas] === "done" ? 1 : 0));
    });
  };

  const post = async (url, body) => {
    const res = await fetch(url, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  };

  const disarm = (btn) => {
    clearTimeout(btn.disarmTimer);
    if (!btn.dataset.armed) return;
    delete btn.dataset.armed;
    btn.classList.remove("armed");
    const label = btn.querySelector(".state");
    if (label) label.textContent = btn.dataset.was;
    btn.title = btn.dataset.tip;
  };
  const arm = (btn) => {
    btn.dataset.armed = "1";
    btn.classList.add("armed");
    btn.dataset.tip = btn.title;
    btn.title = "Once more to untick";
    const label = btn.querySelector(".state");
    if (label) {
      btn.dataset.was = label.textContent;
      label.textContent = "once more to untick";
    }
    btn.disarmTimer = setTimeout(() => disarm(btn), 3000);
  };

  document.addEventListener("click", async (ev) => {
    const btn = ev.target.closest("[data-roll] [data-stage]");
    if (!btn) return;
    const id = btn.closest("[data-roll]").dataset.roll;
    const stage = btn.dataset.stage;
    const target = nextState(stage, btn.dataset.state);
    if (stage === "picked" && (!target || btn.closest(".stagebar"))) return toScans(id);
    if (target === "todo" && !btn.dataset.armed) return arm(btn);
    disarm(btn);
    btn.classList.add("busy");
    try {
      paint(await post(`/api/rolls/${id}/stage`, { stage, value: asValue(target) }));
    } catch (e) {
      btn.classList.remove("busy");
      alert("Could not save: " + e.message);
    }
  });

  const boxes = [...document.querySelectorAll(".rowsel")];
  const bar = document.getElementById("bulkbar");
  if (boxes.length && bar) {
    let last = null;
    const stageSel = document.getElementById("bulkstage");

    const selected = () => boxes.filter((b) => b.checked);
    const refresh = () => {
      const n = selected().length;
      bar.hidden = n === 0;
      document.getElementById("bulkcount").textContent = n;
      const kind = stageSel.value === "picked" ? "picked" : "tick";
      bar.querySelectorAll("[data-for]").forEach((b) => (b.hidden = b.dataset.for !== kind));
    };
    boxes.forEach((b, i) => b.addEventListener("click", (ev) => {
      if (ev.shiftKey && last !== null) {
        const [a, z] = [Math.min(last, i), Math.max(last, i)];
        for (let k = a; k <= z; k++) boxes[k].checked = b.checked;
      }
      last = i;
      refresh();
    }));
    document.getElementById("selall")?.addEventListener("change", (ev) => {
      boxes.forEach((b) => (b.checked = ev.target.checked));
      refresh();
    });
    document.getElementById("bulknone").addEventListener("click", () => {
      boxes.forEach((b) => (b.checked = false));
      const all = document.getElementById("selall");
      if (all) all.checked = false;
      refresh();
    });
    stageSel.addEventListener("change", refresh);
    bar.querySelectorAll("[data-bulk]").forEach((btn) => btn.addEventListener("click", async () => {
      const ids = selected().map((b) => b.value);
      const value = { done: "done", skip: "skip", all: "all", scanned: "scanned", clear: false }[btn.dataset.bulk];
      try {
        const res = await post("/api/bulk", { ids, stage: stageSel.value, value });
        res.updated.forEach(paint);
      } catch (e) {
        alert("Could not save: " + e.message);
      }
    }));
    refresh();
  }

  const placebar = document.getElementById("placebar");
  let undoLast = null;
  if (placebar) {
    const binder = placebar.dataset.binder;
    const sleeveIn = document.getElementById("rsleeve");
    const twoIn = document.getElementById("rtwo");
    const idIn = document.getElementById("placeid");
    const lastEl = document.getElementById("lastplaced");
    const undoBtn = document.getElementById("undo");
    const stack = [];
    const rowFor = (id) => document.querySelector(`.placeable[data-id="${id}"]`);
    const say = (text, warn) => { lastEl.textContent = text; lastEl.classList.toggle("warn", !!warn); };
    const place = async (raw) => {
      const num = parseInt(String(raw).replace(/^[a-z]+/i, ""), 10);
      if (!num) return;
      const id = document.body.dataset.prefix + String(num).padStart(3, "0");
      const sleeve = parseInt(sleeveIn.value, 10) || 1;
      try {
        const res = await post(`/api/rolls/${id}/place`, { binder, sleeve, sleeves: twoIn.checked ? 2 : 1 });
        stack.push(res);
        sleeveIn.value = res.next;
        twoIn.checked = false;
        const row = rowFor(id);
        if (row) {
          row.classList.add("placed");
          row.querySelector(".loc").textContent = `→ ${res.where}`;
        }
        say(`${id} → ${res.where}` + (res.clash.length ? ` · shares a sleeve with ${res.clash.join(", ")}` : ""), res.clash.length);
        undoBtn.hidden = false;
      } catch (e) {
        let why = e.message;
        try { why = JSON.parse(why).detail || why; } catch (_) {}
        say(`Could not place ${id}: ${why}`, true);
      }
    };
    undoLast = async () => {
      const last = stack.pop();
      if (!last) return;
      const b = last.before;
      try {
        await post(`/api/rolls/${last.id}/place`, { binder: b.binder, sleeve: b.sleeve, sleeves: b.sleeves, undo: true, unfile: !b.filed });
        sleeveIn.value = last.sleeve;
        twoIn.checked = last.sleeves > 1;
        const was = b.filed ? b.where || "—" : "not filed";
        const row = rowFor(last.id);
        if (row) {
          row.classList.remove("placed");
          row.querySelector(".loc").textContent = was;
        }
        say(`Undid ${last.id}; back to ${was}.`);
        undoBtn.hidden = stack.length === 0;
      } catch (e) {
        stack.push(last);
        say("Could not undo: " + e.message, true);
      }
    };
    undoBtn.addEventListener("click", undoLast);
    document.querySelectorAll(".placeable").forEach((btn) => btn.addEventListener("click", () => {
      if (!btn.classList.contains("placed")) place(btn.dataset.id);
    }));
    document.getElementById("placeform").addEventListener("submit", (ev) => {
      ev.preventDefault();
      place(idIn.value);
      idIn.value = "";
    });
  }
  document.getElementById("rbinder")?.addEventListener("change", (ev) => ev.target.form.requestSubmit());

  document.querySelectorAll("input[list]").forEach((input) => {
    const list = document.getElementById(input.getAttribute("list"));
    if (!list) return;
    const options = [...list.options].map((o) => o.value).filter(Boolean);
    input.removeAttribute("list");
    const host = input.parentElement;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    const box = document.createElement("div");
    box.className = "suggest";
    box.setAttribute("role", "listbox");
    box.hidden = true;
    host.appendChild(box);
    let shown = [], active = -1;
    const viewer = document.getElementById("viewer");
    const vImg = document.getElementById("viewer-img");
    const vPane = document.getElementById("viewer-pane");
    const vNeg = document.getElementById("viewer-neg");
    let at = 0;
    const view = (i) => {
      at = (i + files.length) % files.length;
      vImg.src = urls[at];
      vImg.alt = `Photo ${at + 1}`;
      vPane.classList.remove("full");
      document.getElementById("viewer-label").textContent =
        `${at + 1} of ${files.length} · ${assign[at] >= 0 ? label(slots[assign[at]]) : "skipped"}`;
      if (!viewer.open) viewer.showModal();
    };
    vImg.addEventListener("click", (e) => {
      const full = !vPane.classList.contains("full");
      const fx = e.offsetX / vImg.clientWidth, fy = e.offsetY / vImg.clientHeight;
      vPane.classList.toggle("full", full);
      if (full) {
        vPane.scrollLeft = fx * vImg.naturalWidth - vPane.clientWidth / 2;
        vPane.scrollTop = fy * vImg.naturalHeight - vPane.clientHeight / 2;
      }
    });
    viewer.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => view(at + +b.dataset.step)));
    vNeg.addEventListener("click", () => {
      const on = vNeg.getAttribute("aria-pressed") !== "true";
      vNeg.setAttribute("aria-pressed", String(on));
      vPane.classList.toggle("inverted", on);
    });
    viewer.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") view(at - 1);
      if (e.key === "ArrowRight") view(at + 1);
    });
    let x0 = null;
    vPane.addEventListener("touchstart", (e) => (x0 = e.touches.length === 1 && !vPane.classList.contains("full") ? e.touches[0].clientX : null), { passive: true });
    vPane.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) view(at + (dx < 0 ? 1 : -1));
      x0 = null;
    });

    const close = () => { box.hidden = true; active = -1; };
    const mark = () => [...box.children].forEach((b, k) => b.classList.toggle("on", k === active));
    const pick = (value) => {
      input.value = value;
      close();
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const open = () => {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      shown = options.filter((o) => o !== input.value && words.every((w) => o.toLowerCase().includes(w))).slice(0, 8);
      box.replaceChildren(...shown.map((o) => {
        const b = document.createElement("button");
        b.type = "button";
        b.tabIndex = -1;
        b.textContent = o;
        b.addEventListener("pointerdown", (ev) => { ev.preventDefault(); pick(o); });
        return b;
      }));
      active = -1;
      if (!shown.length) return close();
      box.style.top = `${input.offsetTop + input.offsetHeight + 4}px`;
      box.style.left = `${input.offsetLeft}px`;
      box.style.width = `${Math.max(input.offsetWidth, 160)}px`;
      box.hidden = false;
    };
    input.addEventListener("focus", open);
    input.addEventListener("input", (ev) => ev.isTrusted && open());
    input.addEventListener("blur", close);
    input.addEventListener("keydown", (ev) => {
      if (box.hidden) {
        if (ev.key === "ArrowDown") { open(); ev.preventDefault(); }
        return;
      }
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        active = ev.key === "ArrowDown" ? (active + 1) % shown.length : active <= 0 ? shown.length - 1 : active - 1;
        mark();
      } else if (ev.key === "Enter" && active >= 0 && !ev.metaKey && !ev.ctrlKey) {
        ev.preventDefault();
        pick(shown[active]);
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        close();
      }
    });
  });

  const filedBox = document.getElementById("filedbox");
  if (filedBox) {
    const syncPlace = () => document.querySelectorAll("[data-place]").forEach((f) => {
      f.classList.toggle("off", !filedBox.checked);
      f.querySelectorAll("input").forEach((i) => (i.disabled = !filedBox.checked));
    });
    filedBox.addEventListener("change", syncPlace);
    syncPlace();
  }

  const keys = document.getElementById("keys");
  const showKeys = () => keys && !keys.open && keys.showModal();
  document.getElementById("kbd")?.addEventListener("click", showKeys);
  keys?.addEventListener("click", (ev) => ev.target === keys && keys.close());
  if (/Mac|iPhone|iPad/.test(navigator.platform)) document.querySelectorAll("kbd.mod").forEach((k) => (k.textContent = "⌘"));

  const page = document.body.dataset.page;

  const batchIn = document.getElementById("batch-in");
  if (batchIn) {
    const slots = JSON.parse(document.getElementById("slots").textContent);
    const box = document.getElementById("batch");
    const list = document.getElementById("batch-list");
    const warn = document.getElementById("batch-warn");
    const status = document.getElementById("batch-status");
    const save = document.getElementById("batch-save");
    const shoot = document.querySelector(".card.shoot");
    let files = [], assign = [], skip = [], urls = [], busy = false, finished = false;

    const label = (s) => [s.sheet ? `${s.id} sheet ${s.sheet}` : s.id, s.where].join(" · ");
    const reflow = (from) => {
      let prev = -1;
      for (let j = from; j >= 0; j--) if (assign[j] >= 0) { prev = assign[j]; break; }
      for (let j = from + 1; j < files.length; j++) {
        if (skip[j]) continue;
        assign[j] = prev + 1 < slots.length ? ++prev : -1;
      }
    };
    const check = () => {
      const used = assign.filter((a) => a >= 0);
      const dup = used.find((a, i) => used.indexOf(a) !== i);
      const n = used.length;
      warn.hidden = dup === undefined;
      if (dup !== undefined) warn.textContent = `Two photos are set to ${label(slots[dup])}. Change or skip one.`;
      save.disabled = busy || n === 0 || dup !== undefined;
      save.textContent = `Save ${n} sheet${n === 1 ? "" : "s"}`;
      if (!busy) status.textContent = files.length - n ? `${files.length - n} skipped` : "";
    };
    const draw = () => {
      list.innerHTML = "";
      files.forEach((f, i) => {
        const li = document.createElement("li");
        const img = document.createElement("img");
        img.src = urls[i];
        img.alt = `Photo ${i + 1}`;
        img.loading = "lazy";
        img.addEventListener("click", () => view(i));
        const sel = document.createElement("select");
        sel.setAttribute("aria-label", `Roll for photo ${i + 1}`);
        sel.add(new Option("Skip this photo", "-1"));
        slots.forEach((s, k) => sel.add(new Option(label(s), String(k))));
        sel.value = String(assign[i]);
        sel.addEventListener("change", () => {
          assign[i] = +sel.value;
          skip[i] = assign[i] < 0;
          reflow(i);
          list.querySelectorAll("select").forEach((s, j) => (s.value = String(assign[j])));
          list.querySelectorAll(".what").forEach((w, j) => (w.textContent = assign[j] >= 0 ? slots[assign[j]].what : ""));
          list.querySelectorAll("li").forEach((l, j) => l.classList.toggle("skipped", assign[j] < 0));
          check();
        });
        const meta = document.createElement("div");
        const what = document.createElement("span");
        what.className = "what muted small";
        what.textContent = assign[i] >= 0 ? slots[assign[i]].what : "";
        const mark = document.createElement("span");
        mark.className = "mark";
        meta.append(sel, what, mark);
        li.append(img, meta);
        li.classList.toggle("skipped", assign[i] < 0);
        list.append(li);
      });
      check();
    };
    const viewer = document.getElementById("viewer");
    const vImg = document.getElementById("viewer-img");
    const vPane = document.getElementById("viewer-pane");
    const vNeg = document.getElementById("viewer-neg");
    let at = 0;
    const view = (i) => {
      at = (i + files.length) % files.length;
      vImg.src = urls[at];
      vImg.alt = `Photo ${at + 1}`;
      vPane.classList.remove("full");
      document.getElementById("viewer-label").textContent =
        `${at + 1} of ${files.length} · ${assign[at] >= 0 ? label(slots[assign[at]]) : "skipped"}`;
      if (!viewer.open) viewer.showModal();
    };
    vImg.addEventListener("click", (e) => {
      const full = !vPane.classList.contains("full");
      const fx = e.offsetX / vImg.clientWidth, fy = e.offsetY / vImg.clientHeight;
      vPane.classList.toggle("full", full);
      if (full) {
        vPane.scrollLeft = fx * vImg.naturalWidth - vPane.clientWidth / 2;
        vPane.scrollTop = fy * vImg.naturalHeight - vPane.clientHeight / 2;
      }
    });
    viewer.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => view(at + +b.dataset.step)));
    vNeg.addEventListener("click", () => {
      const on = vNeg.getAttribute("aria-pressed") !== "true";
      vNeg.setAttribute("aria-pressed", String(on));
      vPane.classList.toggle("inverted", on);
    });
    viewer.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") view(at - 1);
      if (e.key === "ArrowRight") view(at + 1);
    });
    let x0 = null;
    vPane.addEventListener("touchstart", (e) => (x0 = e.touches.length === 1 && !vPane.classList.contains("full") ? e.touches[0].clientX : null), { passive: true });
    vPane.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) view(at + (dx < 0 ? 1 : -1));
      x0 = null;
    });

    const close = () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      files = []; assign = []; skip = []; urls = [];
      box.hidden = true;
      if (shoot) shoot.hidden = false;
      batchIn.value = "";
    };
    batchIn.addEventListener("change", () => {
      files = [...batchIn.files];
      if (!files.length) return;
      urls = files.map((f) => URL.createObjectURL(f));
      assign = files.map((_, i) => (i < slots.length ? i : -1));
      skip = files.map(() => false);
      box.hidden = false;
      if (shoot) shoot.hidden = true;
      draw();
      box.scrollIntoView({ block: "start" });
    });
    document.getElementById("batch-cancel").addEventListener("click", () => !busy && close());
    save.addEventListener("click", async () => {
      if (finished) return location.reload();
      if (busy) return;
      busy = true;
      list.querySelectorAll("select").forEach((s) => (s.disabled = true));
      const todo = files.map((f, i) => [f, assign[i], i]).filter(([, a]) => a >= 0);
      let ok = 0, failed = 0;
      for (const [f, a, i] of todo) {
        status.textContent = `Saving ${ok + failed + 1} of ${todo.length}…`;
        save.disabled = true;
        const mark = list.children[i].querySelector(".mark");
        const body = new FormData();
        body.append("photo", f, f.name || "sheet.jpg");
        try {
          const res = await fetch(`/api/rolls/${slots[a].id}/sheet`, { method: "POST", body });
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.status);
          mark.textContent = "✓";
          ok++;
        } catch (e) {
          mark.textContent = `✗ ${e.message}`;
          mark.classList.add("bad");
          failed++;
        }
      }
      busy = false;
      finished = true;
      status.textContent = failed ? `${ok} saved, ${failed} failed: those rolls stay in the list.` : `${ok} saved.`;
      save.textContent = "Done";
      save.disabled = false;
    });
    addEventListener("beforeunload", (e) => busy && e.preventDefault());
  }
  const filters = document.getElementById("filters");
  document.addEventListener("click", (ev) => {
    if (filters?.open && !filters.contains(ev.target)) filters.open = false;
  });
  if (page === "index" && location.hash === "#search") document.querySelector(".search")?.focus();
  const rows = page === "index" ? [...document.querySelectorAll("table.rolls tbody tr")] : [];
  let cur = -1;
  const moveRow = (step) => {
    if (!rows.length) return;
    rows[cur]?.classList.remove("cur");
    cur = cur < 0 ? (step > 0 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, cur + step));
    rows[cur].classList.add("cur");
    rows[cur].scrollIntoView({ block: "nearest" });
  };
  const gapNav = document.querySelector(".rollhead[data-gap-prev]");
  const photoIn = document.getElementById("photo-in");
  let photoByKey = false;
  photoIn?.addEventListener("change", () => {
    if (photoByKey && photoIn.files.length) photoIn.form.requestSubmit();
    photoByKey = false;
  });
  photoIn?.addEventListener("cancel", () => (photoByKey = false));
  document.querySelectorAll("input[data-autosubmit]").forEach((i) =>
    i.addEventListener("change", () => i.files.length && i.form.requestSubmit()));
  document.querySelectorAll("form[data-busy]").forEach((f) =>
    f.addEventListener("submit", () => document.body.classList.add("busy")));
  addEventListener("pageshow", () => document.body.classList.remove("busy"));
  document.querySelectorAll("button[data-pick]").forEach((b) =>
    b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        const res = await (await fetch(`/desktop/pick?kind=${b.dataset.pick}`, { method: "POST" })).json();
        if (res.path) document.getElementById(b.dataset.target).value = res.path;
        else if (res.error) alert(res.error);
      } finally {
        b.disabled = false;
      }
    }));
  const typing = (el) => el?.isContentEditable || (/^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName) && !/^(checkbox|radio|button|submit|file)$/.test(el.type));
  const go = (url) => (location.href = url);

  const loupe = (() => {
    const btn = document.getElementById("loupe");
    if (!btn) return null;
    const zoomBox = document.getElementById("loupezoom");
    const lens = document.createElement("div");
    lens.className = "loupe";
    lens.hidden = true;
    lens.innerHTML = '<div class="loupe-hud"><span class="buf"></span><span class="picks"></span><span class="msg"></span></div>';
    document.body.append(lens);
    const hud = { buf: lens.querySelector(".buf"), picks: lens.querySelector(".picks"), msg: lens.querySelector(".msg") };
    const rollId = document.querySelector(".stagebar")?.dataset.roll;
    const picksField = document.getElementById("picks");
    const pickForm = document.getElementById("pickform");
    let buffer = "", msgTimer = null;
    const full = {};
    const fullUrl = (el) => (el.getAttribute("src") === el.dataset.neg ? el.dataset.fullNeg : el.dataset.fullPos);
    const source = (el) => {
      const url = fullUrl(el);
      if (!url) return el.currentSrc || el.src;
      if (!full[url]) {
        full[url] = "loading";
        const pre = new Image();
        pre.onload = () => {
          full[url] = "ready";
          if (hud.msg.dataset.loading === url) {
            hud.msg.textContent = "";
            delete hud.msg.dataset.loading;
          }
          place();
        };
        pre.onerror = () => (full[url] = "failed");
        pre.src = url;
      }
      if (full[url] === "ready") return url;
      if (full[url] === "loading" && !hud.msg.dataset.loading) {
        hud.msg.dataset.loading = url;
        hud.msg.textContent = "loading full size…";
      }
      return el.currentSrc || el.src;
    };
    const showHud = (msg) => {
      hud.buf.textContent = buffer ? `${buffer}▏` : "#";
      const picks = picksField?.value.trim();
      hud.picks.textContent = picks ? `Picks: ${picks}` : "Type a frame number, Enter to pick";
      if (msg !== undefined) {
        delete hud.msg.dataset.loading;
        hud.msg.textContent = msg;
        clearTimeout(msgTimer);
        msgTimer = setTimeout(() => (hud.msg.textContent = ""), 2500);
      }
    };
    const pick = async (frame) => {
      try {
        const res = await post(`/api/rolls/${rollId}/pick`, { frame });
        if (picksField) {
          picksField.value = res.picks;
          picksField.dispatchEvent(new Event("input"));
        }
        paint(res);
        const head = document.querySelector("#scans h2 .muted");
        if (head) head.textContent = `· ${res.scans}`;
        showHud(`${res.added ? "+" : "−"} ${res.frame}`);
        return true;
      } catch (e) {
        let msg = e.message;
        try { msg = JSON.parse(msg).detail || msg; } catch (_) {}
        showHud(msg);
        return false;
      }
    };
    const key = (k) => {
      if (/^\d$/.test(k) && !/\d\d|A/.test(buffer)) buffer += k;
      else if ((k === "a" || k === "A") && /^\d{1,2}$/.test(buffer)) buffer += "A";
      else if (k === "Backspace" && buffer) buffer = buffer.slice(0, -1);
      else if (k === "Escape" && buffer) buffer = "";
      else if ((k === "Enter" || k === "Tab") && buffer) {
        const f = buffer;
        buffer = "";
        showHud("…");
        pick(f);
        return true;
      } else return /^\d$/.test(k) || (k === "a" || k === "A") && !!buffer;
      showHud();
      return true;
    };
    pickForm?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const input = pickForm.querySelector("input");
      if (input.value.trim() && await pick(input.value.trim())) input.value = "";
    });
    const SPAN = [0.05, 0.5];
    const clamp = (v) => Math.min(SPAN[1], Math.max(SPAN[0], v));
    let on = false, fallback = 0.21, spans = {}, img = null, last = null;
    try {
      on = sessionStorage.getItem("lux-loupe") === "1";
      fallback = clamp(parseFloat(localStorage.getItem("lux-loupe-span")) || fallback);
      spans = JSON.parse(localStorage.getItem("lux-loupe-spans") || "{}");
    } catch (e) {}
    const save = () => {
      try {
        sessionStorage.setItem("lux-loupe", on ? "1" : "0");
        localStorage.setItem("lux-loupe-span", fallback);
        localStorage.setItem("lux-loupe-spans", JSON.stringify(spans));
      } catch (e) {}
    };
    const current = () => img || document.querySelector(".sleeveimg");
    const spanOf = (el) => spans[el?.dataset.sheet] || fallback;
    const power = (el) => lens.offsetWidth / (spanOf(el) * el.getBoundingClientRect().width);
    const label = () => {
      const el = current();
      btn.textContent = on && el ? `Loupe ×${power(el).toFixed(1)}` : "Loupe";
      btn.setAttribute("aria-pressed", on);
      if (zoomBox) zoomBox.hidden = !on;
      if (pickForm) pickForm.hidden = !on;
      if (!on) buffer = "";
      showHud();
      document.body.classList.toggle("loupe-on", on);
      if (!on) lens.hidden = true;
    };
    const place = () => {
      if (!on || !img || !last) return;
      const r = img.getBoundingClientRect();
      const { x, y, touch } = last;
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return (lens.hidden = true);
      lens.hidden = false;
      const p = power(img);
      const w = lens.offsetWidth, h = lens.offsetHeight;
      const keep = (v, size, max) => Math.min(max - size / 2 - 4, Math.max(size / 2 + 4, v));
      lens.style.left = `${keep(x, w, innerWidth)}px`;
      lens.style.top = `${keep(touch ? y - h * 0.75 : y, h, innerHeight)}px`;
      lens.style.backgroundImage = `url("${source(img)}")`;
      lens.style.backgroundSize = `${r.width * p}px ${r.height * p}px`;
      lens.style.backgroundPosition = `${w / 2 - (x - r.left) * p}px ${h / 2 - (y - r.top) * p}px`;
    };
    const track = (ev) => {
      if (img !== ev.currentTarget) {
        img = ev.currentTarget;
        label();
      }
      last = { x: ev.clientX, y: ev.clientY, touch: ev.pointerType === "touch" };
      place();
    };
    const zoom = (dir) => {
      const el = current();
      if (!on || !el) return;
      const s = clamp(spanOf(el) * (dir > 0 ? 1 / 1.15 : 1.15));
      spans[el.dataset.sheet] = fallback = s;
      save();
      label();
      place();
    };
    const toggle = () => {
      on = !on;
      save();
      label();
      place();
    };
    document.querySelectorAll(".sleeveimg").forEach((el) => {
      el.addEventListener("pointermove", track);
      el.addEventListener("pointerdown", track);
      el.addEventListener("pointerleave", () => (lens.hidden = true));
      el.addEventListener("pointerup", (ev) => ev.pointerType === "touch" && (lens.hidden = true));
    });
    window.addEventListener("scroll", () => {
      const under = on && last && !last.touch && document.elementFromPoint(last.x, last.y)?.closest(".sleeveimg");
      if (!under) return (lens.hidden = true);
      if (img !== under) {
        img = under;
        label();
      }
      place();
    }, { passive: true });
    btn.addEventListener("click", toggle);
    zoomBox?.querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => zoom(+b.dataset.zoom)));
    label();
    return { toggle, zoom, key, refresh: place, isOn: () => on };
  })();

  document.addEventListener("keydown", (ev) => {
    if (ev.isComposing || ev.defaultPrevented) return;
    const t = ev.target;
    if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) {
      const form = t.closest?.("form.rollform") || document.querySelector("form.rollform");
      if (!form) return;
      ev.preventDefault();
      const open = form.querySelector('button[value="open"]');
      open ? form.requestSubmit(open) : form.requestSubmit();
      return;
    }
    const pair = { start_year: "end_year", end_year: "start_year", y0: "y1", y1: "y0" }[t.name];
    if (pair && (ev.key === "ArrowUp" || ev.key === "ArrowDown") && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
      ev.preventDefault();
      const other = t.form?.elements[pair];
      const cur = parseInt(t.value, 10);
      const thisYear = new Date().getFullYear();
      const next = Number.isNaN(cur)
        ? parseInt(other?.value, 10) || thisYear
        : cur + (ev.key === "ArrowUp" ? 1 : -1);
      t.value = Math.min(thisYear, Math.max(1900, next));
      t.select();
      return;
    }
    if (ev.key === "Escape" && filters?.open) {
      filters.open = false;
      filters.querySelector("summary").focus();
      return;
    }
    if (typing(t)) {
      if (ev.key === "Escape") t.blur();
      return;
    }
    if (ev.metaKey || ev.ctrlKey || ev.altKey || keys?.open) return;
    const k = ev.key;
    if (page === "index" && rows.length) {
      const row = rows[cur];
      const rowAct = {
        j: () => moveRow(1),
        k: () => moveRow(-1),
        x: () => row?.querySelector(".rowsel")?.dispatchEvent(new MouseEvent("click", { bubbles: true })),
        X: () => row?.querySelector(".rowsel")?.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })),
        Enter: row && !t.closest?.("a, button, input, select, textarea, summary") ? () => go(row.querySelector(".rid a").href) : null,
        Escape: bar && !bar.hidden ? () => document.getElementById("bulknone").click() : null,
      }[k];
      if (rowAct) {
        ev.preventDefault();
        return rowAct();
      }
    }
    if (page === "roll" && loupe?.isOn() && loupe.key(k)) {
      ev.preventDefault();
      return;
    }
    if (page === "roll" && ev.shiftKey && gapNav && (k === "ArrowLeft" || k === "ArrowRight")) {
      ev.preventDefault();
      const id = gapNav.dataset[k === "ArrowLeft" ? "gapPrev" : "gapNext"];
      if (id) go(`/rolls/${id}`);
      return;
    }
    const act = {
      "?": showKeys,
      n: () => go("/add"),
      i: () => go("/rolls"),
      h: () => go("/"),
      ".": () => go("/last"),
      d: () => go("/docs"),
      F: () => go("/field"),
      l: () => go("/load"),
      t: () => lamp?.click(),
      "/": () => (page === "index" ? document.querySelector(".search")?.select() : page === "refile" && document.getElementById("placeid") ? document.getElementById("placeid").focus() : go("/rolls#search")),
      u: page === "refile" && undoLast ? undoLast : null,
      f: page === "index" && filters ? () => { filters.open = true; filters.querySelector(".pop input[type=checkbox]")?.focus(); } : null,
    }[k] || (page === "roll" && {
      ArrowLeft: () => document.querySelector(".nav-arrow:not(.off)[aria-label^=Prev]")?.click(),
      ArrowRight: () => document.querySelector(".nav-arrow:not(.off)[aria-label^=Next]")?.click(),
      e: () => {
        const c = document.getElementById("contents");
        c?.focus();
        c?.setSelectionRange(c.value.length, c.value.length);
      },
      L: () => document.querySelector(".stagebar [data-stage=linked]")?.click(),
      s: () => document.querySelector(".stagebar [data-stage=picked]")?.click(),
      v: () => document.getElementById("flip")?.click(),
      z: () => loupe?.toggle(),
      x: () => loupe?.zoom(-1),
      c: () => loupe?.zoom(1),
      Escape: loupe?.isOn() ? () => loupe.toggle() : null,
      p: () => { photoByKey = true; photoIn?.click(); },
    }[k]);
    if (!act) return;
    ev.preventDefault();
    act();
  });

  const flip = document.getElementById("flip");
  flip?.addEventListener("click", () => {
    const neg = flip.getAttribute("aria-pressed") !== "true";
    document.querySelectorAll(".sleeveimg").forEach((img) => (img.src = neg ? img.dataset.neg : img.dataset.pos));
    document.querySelector(".sleeveimg")?.addEventListener("load", () => loupe?.refresh(), { once: true });
    flip.setAttribute("aria-pressed", neg);
    flip.textContent = neg ? "Show positive" : "Show negative";
  });

  const picksIn = document.getElementById("picks");
  const scansIn = document.getElementById("scans-in");
  const chipBox = document.getElementById("framechips");
  if (picksIn && scansIn && chipBox) {
    const expand = (text) => {
      const t = text.trim().toLowerCase();
      if (!t || ["none", "nothing", "-", "all", "*"].includes(t)) return [];
      const out = [];
      t.replace(/\s*[-–—]\s*/g, "-").split(/[,;\s]+/).forEach((p) => {
        const r = p.match(/^(\d{1,2})(a?)-(\d{1,2})(a?)$/);
        if (r) {
          if (r[2] !== r[4]) return;
          const [a, z] = [+r[1], +r[3]].sort((x, y) => x - y);
          for (let n = a; n <= z && z - a <= 45; n++) out.push(String(n) + (r[2] ? "A" : ""));
        } else if (/^\d{1,2}a?$/.test(p)) {
          out.push(p === "00" ? "00" : String(parseInt(p, 10)) + (p.endsWith("a") ? "A" : ""));
        }
      });
      return [...new Set(out)];
    };
    const draw = () => {
      const picks = expand(picksIn.value);
      const all = scansIn.value.trim().toLowerCase() === "all";
      const done = new Set(expand(scansIn.value));
      chipBox.replaceChildren(...picks.map((f) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "fchip" + (all || done.has(f) ? " on" : "");
        b.textContent = f;
        b.setAttribute("aria-pressed", all || done.has(f));
        b.addEventListener("click", () => {
          const cur = scansIn.value.trim().toLowerCase() === "all" ? new Set(picks) : new Set(expand(scansIn.value));
          cur.has(f) ? cur.delete(f) : cur.add(f);
          scansIn.value = [...picks.filter((x) => cur.has(x)), ...[...cur].filter((x) => !picks.includes(x))].join(", ");
          draw();
        });
        return b;
      }));
      chipBox.hidden = picks.length === 0;
    };
    picksIn.addEventListener("input", draw);
    scansIn.addEventListener("input", draw);
    document.querySelectorAll("[data-fill]").forEach((b) => b.addEventListener("click", () => {
      const target = document.getElementById(b.dataset.fill);
      target.value = b.dataset.from ? document.getElementById(b.dataset.from).value : b.dataset.value;
      draw();
      target.focus();
    }));
    draw();
    if (location.hash === "#scans" && !picksIn.value) picksIn.focus();
  }
})();
