const STORAGE_KEY = "ytDailyTimer";
const HISTORY_LIMIT = 30;

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function emptyState(date = todayKey()) {
  return {
    date,
    seconds: 0,
    history: {},
  };
}

function normalizeState(raw) {
  if (!raw || typeof raw !== "object") return emptyState();
  return {
    date: typeof raw.date === "string" ? raw.date : todayKey(),
    seconds: typeof raw.seconds === "number" ? raw.seconds : 0,
    history: raw.history && typeof raw.history === "object" ? { ...raw.history } : {},
  };
}

function pruneHistory(history) {
  const keys = Object.keys(history).sort();
  if (keys.length <= HISTORY_LIMIT) return history;
  const keep = keys.slice(-HISTORY_LIMIT);
  const next = {};
  for (const key of keep) next[key] = history[key];
  return next;
}

async function getState() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  let state = normalizeState(data[STORAGE_KEY]);
  const today = todayKey();

  if (state.date !== today) {
    if (state.date && state.seconds > 0) {
      state.history[state.date] = state.seconds;
    }
    state.history = pruneHistory(state.history);
    state.date = today;
    state.seconds = state.history[today] || 0;
    delete state.history[today];
    await chrome.storage.local.set({ [STORAGE_KEY]: state });
  }

  return state;
}

async function setState(state) {
  state.history = pruneHistory(state.history || {});
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

function shiftDateKey(dateKey, daysBack) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() - daysBack);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function buildLastDays(state, count = 10) {
  const days = [];
  for (let i = 0; i < count; i++) {
    const date = shiftDateKey(state.date, i);
    const seconds = i === 0 ? state.seconds : state.history[date] || 0;
    days.push({ date, seconds });
  }
  return days;
}

function averageSeconds(days) {
  if (!days.length) return 0;
  const total = days.reduce((sum, day) => sum + day.seconds, 0);
  return Math.round(total / days.length);
}

chrome.runtime.onInstalled.addListener(() => {
  getState();
  chrome.alarms.create("midnightReset", { periodInMinutes: 1 });
});

chrome.runtime.onStartup.addListener(() => {
  getState();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === "midnightReset") {
    await getState();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    if (message.type === "GET_TIME") {
      const state = await getState();
      sendResponse({ seconds: state.seconds, date: state.date });
      return;
    }

    if (message.type === "GET_STATS") {
      const state = await getState();
      const days = buildLastDays(state, 10);
      sendResponse({
        seconds: state.seconds,
        date: state.date,
        days,
        average: averageSeconds(days),
      });
      return;
    }

    if (message.type === "ADD_SECONDS") {
      const state = await getState();
      state.seconds += message.seconds || 0;
      await setState(state);
      sendResponse({ seconds: state.seconds, date: state.date });
      return;
    }

    if (message.type === "RESET_TODAY") {
      const state = await getState();
      state.seconds = 0;
      await setState(state);
      sendResponse({ seconds: 0, date: state.date });
    }
  })();
  return true;
});
