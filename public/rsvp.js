const form = document.getElementById("rsvpForm");
const attendance = document.getElementById("attendance");
const guestCount = document.getElementById("guestCount");
const submitButton = form.querySelector("button[type=submit]");
const status = document.getElementById("rsvpStatus");
const wall = document.getElementById("buku-ucapan");
const list = document.getElementById("wishesWallList");
const feedback = document.getElementById("wishesFeedback");
const refreshButton = document.getElementById("refreshWishes");
const moreButton = document.getElementById("moreWishes");
const liveStatus = document.getElementById("wishesLiveStatus");
const endpoint = "/api/rsvp";
const liveEndpoint = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/rsvp/live`;
const fallbackPollMs = 8000;
let nextPage = null;
let activeRead;
let syncedThrough = null;
let liveSocket = null;
let reconnectTimer;
let reconnectDelay = 1000;
let fallbackTimer;
let catchingUp = false;
let hiddenTimer;
let paused = false;

function wishCard(item) {
  const card = document.createElement("article");
  const header = document.createElement("header");
  const name = document.createElement("strong");
  const badge = document.createElement("span");
  const attending = item.attendance === "attending";
  card.className = "wish-card";
  card.dataset.id = String(item.id);
  name.textContent = item.name;
  badge.className = attending ? "wish-attendance" : "wish-attendance is-absent";
  badge.textContent = attending ? "Hadir" : "Tidak hadir";
  header.append(name, badge);
  card.append(header);
  if (item.wish) {
    const message = document.createElement("p");
    message.textContent = item.wish;
    card.append(message);
  }
  return card;
}

// Places a wish in id order (newest first) unless it is already shown.
function showWish(item, { highlight = false } = {}) {
  if (!item || !Number.isInteger(item.id) || list.querySelector(`[data-id="${item.id}"]`)) return false;
  const card = wishCard(item);
  if (highlight) {
    card.classList.add("is-new");
    setTimeout(() => card.classList.remove("is-new"), 5000);
  }
  const after = [...list.children].find(existing => Number(existing.dataset.id) < item.id);
  if (after) list.insertBefore(card, after);
  else if (nextPage === null || !list.childElementCount) list.append(card);
  else return false; // belongs to an older page that hasn't been loaded yet
  feedback.textContent = "";
  return true;
}

function setLiveState(state) {
  if (!liveStatus) return;
  liveStatus.dataset.state = state;
  liveStatus.textContent = {
    live: "Ucapan baru muncul otomatis",
    polling: "Ucapan baru diperiksa otomatis",
    connecting: "Menyambungkan pembaruan otomatis…",
  }[state];
}

async function catchUp() {
  if (syncedThrough === null) {
    if (!activeRead) loadWishes();
    return;
  }
  if (catchingUp) return;
  catchingUp = true;
  try {
    for (let round = 0; round < 10; round++) {
      const response = await fetch(`${endpoint}?after=${syncedThrough}`, { cache: "no-store" });
      if (!response.ok) break;
      const { items } = await response.json();
      for (const item of items) showWish(item, { highlight: true });
      if (items.length) syncedThrough = items[items.length - 1].id;
      if (items.length < 50) break;
    }
  } catch {
    // Network hiccup: the next reconnect or fallback check tries again.
  } finally {
    catchingUp = false;
  }
}

function startFallbackPolling() {
  if (fallbackTimer) return;
  fallbackTimer = setInterval(() => {
    if (document.visibilityState === "visible") catchUp();
  }, fallbackPollMs);
}

function stopFallbackPolling() {
  clearInterval(fallbackTimer);
  fallbackTimer = undefined;
}

function scheduleReconnect(delay = reconnectDelay) {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(connectLive, delay);
  reconnectDelay = Math.min(reconnectDelay * 2, 30000);
}

function connectLive() {
  clearTimeout(reconnectTimer);
  if (paused || liveSocket) return;
  startFallbackPolling();
  if (!("WebSocket" in window)) {
    setLiveState("polling");
    return;
  }
  let socket;
  try {
    socket = new WebSocket(liveEndpoint);
  } catch {
    setLiveState("polling");
    scheduleReconnect();
    return;
  }
  liveSocket = socket;
  socket.addEventListener("open", () => {
    if (liveSocket !== socket) return;
    reconnectDelay = 1000;
    if (syncedThrough !== null) stopFallbackPolling();
    setLiveState("live");
    catchUp();
  });
  socket.addEventListener("message", event => {
    if (liveSocket !== socket || syncedThrough === null) return;
    try {
      const message = JSON.parse(event.data);
      if (message?.type === "wishes" && Array.isArray(message.items)) {
        for (const item of message.items) showWish(item, { highlight: true });
      }
    } catch {
      // Ignore malformed messages.
    }
  });
  socket.addEventListener("close", event => {
    if (liveSocket !== socket) return;
    liveSocket = null;
    if (paused) return;
    setLiveState("polling");
    startFallbackPolling();
    scheduleReconnect(event.code === 1012 ? 0 : reconnectDelay);
  });
}

async function loadWishes({ append = false } = {}) {
  if (append && nextPage === null) return;
  activeRead?.abort();
  activeRead = new AbortController();
  const { signal } = activeRead;
  refreshButton.disabled = moreButton.disabled = true;
  if (!list.childElementCount) feedback.textContent = "Memuat buku ucapan…";

  try {
    const response = await fetch(append ? `${endpoint}?before=${nextPage}` : endpoint, { signal, cache: "no-store" });
    if (!response.ok) throw new Error();
    const { items, next } = await response.json();
    if (signal.aborted) return;
    const cards = items.map(wishCard);
    const newest = items[0]?.id ?? 0;
    if (append) {
      const existingIds = new Set([...list.children].map(card => card.dataset.id));
      list.append(...cards.filter(card => !existingIds.has(card.dataset.id)));
    } else {
      const newer = [...list.children].filter(card => Number(card.dataset.id) > newest);
      list.replaceChildren(...newer, ...cards);
    }
    nextPage = next;
    moreButton.hidden = nextPage === null;
    feedback.textContent = list.childElementCount ? "" : "Belum ada ucapan. Jadilah yang pertama mengirim doa.";
    if (!append) {
      syncedThrough ??= newest;
      if (liveSocket && liveSocket.readyState === WebSocket.OPEN) stopFallbackPolling();
      catchUp();
    }
  } catch {
    if (!signal.aborted) feedback.textContent = "Buku ucapan belum bisa dimuat. Silakan coba lagi.";
  } finally {
    if (!signal.aborted) {
      activeRead = undefined;
      refreshButton.disabled = moreButton.disabled = false;
    }
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (submitButton.disabled) return;
  const name = document.getElementById("guest").value.trim();
  if (!name) {
    status.dataset.state = "error";
    status.textContent = "Isi nama tamu terlebih dahulu.";
    document.getElementById("guest").focus();
    return;
  }
  submitButton.disabled = true;
  status.dataset.state = "pending";
  status.textContent = "Menyimpan konfirmasi…";

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        attendance: attendance.value,
        guestCount: Number(guestCount.value),
        wish: document.getElementById("wish").value.trim(),
      }),
    });
    if (!response.ok) throw new Error();
    const { item } = await response.json();
    if (!list.querySelector(`[data-id="${item.id}"]`) && !showWish(item, { highlight: true })) list.prepend(wishCard(item));
    list.scrollTop = 0;
    feedback.textContent = "";
    form.reset();
    guestCount.disabled = false;
    status.dataset.state = "saved";
    status.textContent = "Konfirmasi tersimpan. Terima kasih!";
    document.getElementById("wishesWallTitle").focus({ preventScroll: true });
    wall.scrollIntoView();
  } catch {
    status.dataset.state = "error";
    status.textContent = "Konfirmasi belum tersimpan. Silakan coba lagi.";
  } finally {
    submitButton.disabled = false;
  }
});

attendance.addEventListener("change", () => {
  guestCount.disabled = attendance.value === "not_attending";
});
refreshButton.addEventListener("click", () => loadWishes());
moreButton.addEventListener("click", () => loadWishes({ append: true }));
// Background tabs give up their live connection after a minute and catch up
// with anything they missed as soon as the guest comes back.
document.addEventListener("visibilitychange", () => {
  clearTimeout(hiddenTimer);
  if (document.visibilityState === "hidden") {
    hiddenTimer = setTimeout(() => {
      paused = true;
      clearTimeout(reconnectTimer);
      stopFallbackPolling();
      liveSocket?.close(1000, "Tab hidden");
      liveSocket = null;
    }, 60000);
    return;
  }
  if (paused) {
    paused = false;
    reconnectDelay = 1000;
    setLiveState("connecting");
  }
  catchUp();
  connectLive();
});
window.addEventListener("online", () => {
  catchUp();
  reconnectDelay = 1000;
  connectLive();
});
setLiveState("connecting");
loadWishes();
connectLive();
