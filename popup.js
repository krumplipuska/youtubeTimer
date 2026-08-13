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

async function refresh() {
  const res = await chrome.runtime.sendMessage({ type: "GET_STATS" });
  if (!res) return;

  const timeEl = document.getElementById("time");
  const avgEl = document.getElementById("avg");
  const listEl = document.getElementById("days");

  if (timeEl) timeEl.textContent = formatTime(res.seconds || 0);
  if (avgEl) avgEl.textContent = `Ø ${formatTime(res.average || 0)} (10 Tage)`;

  if (listEl && Array.isArray(res.days)) {
    listEl.innerHTML = res.days
      .map(
        (day, index) => `
      <li class="row${index === 0 ? " is-today" : ""}">
        <span>${formatDateLabel(day.date)}</span>
        <span class="value">${formatTime(day.seconds)}</span>
      </li>
    `
      )
      .join("");
  }
}

document.getElementById("reset").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "RESET_TODAY" });
  await refresh();
});

refresh();
setInterval(refresh, 1000);
