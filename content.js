(() => {
  const TIMER_ID = "yt-daily-timer-badge";
  const DROPDOWN_ID = "yt-daily-timer-dropdown";
  const TICK_MS = 1000;
  let seconds = 0;
  let tickTimer = null;
  let visible = !document.hidden;
  let focused = document.hasFocus();
  let lastFlush = Date.now();
  let pendingSeconds = 0;
  let dropdownOpen = false;

  function formatTime(totalSeconds) {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = Math.floor(totalSeconds % 60);
    return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
  }

  function formatDateLabel(dateKey) {
    const [y, m, d] = dateKey.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    const sameDay = (a, b) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    if (sameDay(date, today)) return "Heute";
    if (sameDay(date, yesterday)) return "Gestern";

    return date.toLocaleDateString("de-DE", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
    });
  }

  function updateDisplay() {
    const el = document.getElementById(TIMER_ID);
    if (!el) return;
    const timeEl = el.querySelector(".yt-daily-timer__time");
    if (timeEl) timeEl.textContent = formatTime(seconds);
  }

  function isTracking() {
    return visible && focused;
  }

  async function loadTime() {
    try {
      const res = await chrome.runtime.sendMessage({ type: "GET_TIME" });
      if (res && typeof res.seconds === "number") {
        seconds = res.seconds;
        updateDisplay();
      }
    } catch {
      // Extension context may be invalidated after reload
    }
  }

  async function flushPending() {
    if (pendingSeconds <= 0) return;
    const toAdd = pendingSeconds;
    pendingSeconds = 0;
    try {
      const res = await chrome.runtime.sendMessage({
        type: "ADD_SECONDS",
        seconds: toAdd,
      });
      if (res && typeof res.seconds === "number") {
        seconds = res.seconds;
        updateDisplay();
      }
    } catch {
      pendingSeconds += toAdd;
    }
  }

  function onTick() {
    if (!isTracking()) {
      lastFlush = Date.now();
      return;
    }
    pendingSeconds += 1;
    seconds += 1;
    updateDisplay();

    const now = Date.now();
    if (now - lastFlush >= 5000) {
      lastFlush = now;
      flushPending();
    }
  }

  function startTicking() {
    if (tickTimer) return;
    tickTimer = setInterval(onTick, TICK_MS);
  }

  function getOrCreateDropdown() {
    let dropdown = document.getElementById(DROPDOWN_ID);
    if (dropdown) return dropdown;

    dropdown = document.createElement("div");
    dropdown.id = DROPDOWN_ID;
    dropdown.className = "yt-daily-timer-dropdown";
    dropdown.hidden = true;
    dropdown.innerHTML = `
      <div class="yt-daily-timer-dropdown__header">
        <span>Letzte 10 Tage</span>
        <span class="yt-daily-timer-dropdown__avg" id="yt-timer-avg">Ø --:--:--</span>
      </div>
      <ul class="yt-daily-timer-dropdown__list" id="yt-timer-days"></ul>
    `;
    document.documentElement.appendChild(dropdown);
    return dropdown;
  }

  function positionDropdown() {
    const badge = document.getElementById(TIMER_ID);
    const dropdown = document.getElementById(DROPDOWN_ID);
    if (!badge || !dropdown || dropdown.hidden) return;

    const rect = badge.getBoundingClientRect();
    const width = 260;
    let left = rect.right - width;
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
    const top = rect.bottom + 8;

    dropdown.style.left = `${left}px`;
    dropdown.style.top = `${top}px`;
    dropdown.style.width = `${width}px`;
  }

  async function renderStats() {
    const dropdown = getOrCreateDropdown();
    const list = dropdown.querySelector("#yt-timer-days");
    const avgEl = dropdown.querySelector("#yt-timer-avg");
    if (!list || !avgEl) return;

    try {
      await flushPending();
      const res = await chrome.runtime.sendMessage({ type: "GET_STATS" });
      if (!res || !Array.isArray(res.days)) return;

      if (typeof res.seconds === "number") {
        seconds = res.seconds;
        updateDisplay();
      }

      avgEl.textContent = `Ø ${formatTime(res.average || 0)}`;
      list.innerHTML = res.days
        .map((day, index) => {
          const isToday = index === 0;
          return `
            <li class="yt-daily-timer-dropdown__row${isToday ? " is-today" : ""}">
              <span class="yt-daily-timer-dropdown__day">${formatDateLabel(day.date)}</span>
              <span class="yt-daily-timer-dropdown__value">${formatTime(day.seconds)}</span>
            </li>
          `;
        })
        .join("");
    } catch {
      list.innerHTML = `<li class="yt-daily-timer-dropdown__empty">Statistik nicht verfügbar</li>`;
    }
  }

  function openDropdown() {
    const dropdown = getOrCreateDropdown();
    dropdown.hidden = false;
    dropdownOpen = true;
    const badge = document.getElementById(TIMER_ID);
    if (badge) badge.classList.add("is-open");
    positionDropdown();
    renderStats();
  }

  function closeDropdown() {
    const dropdown = document.getElementById(DROPDOWN_ID);
    if (dropdown) dropdown.hidden = true;
    dropdownOpen = false;
    const badge = document.getElementById(TIMER_ID);
    if (badge) badge.classList.remove("is-open");
  }

  function toggleDropdown(event) {
    event.preventDefault();
    event.stopPropagation();
    if (dropdownOpen) closeDropdown();
    else openDropdown();
  }

  function createBadge() {
    if (document.getElementById(TIMER_ID)) return document.getElementById(TIMER_ID);

    const badge = document.createElement("button");
    badge.id = TIMER_ID;
    badge.type = "button";
    badge.className = "yt-daily-timer";
    badge.title = "Klicken für Statistik (letzte 10 Tage)";
    badge.setAttribute("aria-haspopup", "true");
    badge.setAttribute("aria-expanded", "false");
    badge.innerHTML = `
      <span class="yt-daily-timer__label">Heute</span>
      <span class="yt-daily-timer__time">00:00:00</span>
      <span class="yt-daily-timer__chevron" aria-hidden="true"></span>
    `;
    badge.addEventListener("click", toggleDropdown);
    return badge;
  }

  function findInsertTarget() {
    const end =
      document.querySelector("ytd-masthead #end") ||
      document.querySelector("#masthead #end") ||
      document.querySelector("yt-masthead #end");

    if (end) return { parent: end, before: end.firstElementChild };

    const buttons =
      document.querySelector("ytd-masthead #buttons") ||
      document.querySelector("#buttons.ytd-masthead");

    if (buttons) return { parent: buttons, before: buttons.firstElementChild };

    return null;
  }

  function injectBadge() {
    if (document.getElementById(TIMER_ID)) {
      updateDisplay();
      return true;
    }

    const target = findInsertTarget();
    if (!target) return false;

    const badge = createBadge();
    if (target.before) {
      target.parent.insertBefore(badge, target.before);
    } else {
      target.parent.appendChild(badge);
    }
    updateDisplay();
    return true;
  }

  function tryInject() {
    if (injectBadge()) return;
    const observer = new MutationObserver(() => {
      if (injectBadge()) observer.disconnect();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 30000);
  }

  document.addEventListener("visibilitychange", () => {
    visible = !document.hidden;
    if (!visible) {
      flushPending();
      closeDropdown();
    }
  });

  window.addEventListener("focus", () => {
    focused = true;
  });

  window.addEventListener("blur", () => {
    focused = false;
    flushPending();
  });

  window.addEventListener("beforeunload", () => {
    flushPending();
  });

  window.addEventListener("resize", () => {
    if (dropdownOpen) positionDropdown();
  });

  document.addEventListener(
    "click",
    (event) => {
      if (!dropdownOpen) return;
      const badge = document.getElementById(TIMER_ID);
      const dropdown = document.getElementById(DROPDOWN_ID);
      const target = event.target;
      if (badge?.contains(target) || dropdown?.contains(target)) return;
      closeDropdown();
    },
    true
  );

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && dropdownOpen) closeDropdown();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.ytDailyTimer) return;
    const next = changes.ytDailyTimer.newValue;
    if (next && typeof next.seconds === "number") {
      seconds = next.seconds;
      updateDisplay();
      if (dropdownOpen) renderStats();
    }
  });

  let lastUrl = location.href;
  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      tryInject();
      if (dropdownOpen) positionDropdown();
    }
    if (!document.getElementById(TIMER_ID)) {
      tryInject();
    }
  }, 2000);

  loadTime().then(() => {
    tryInject();
    getOrCreateDropdown();
    startTicking();
  });
})();
