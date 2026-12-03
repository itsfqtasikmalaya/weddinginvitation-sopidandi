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
const endpoint = "/api/rsvp";
let nextPage = null;
let activeRead;

function wishCard(item) {
  const card = document.createElement("article");
  const header = document.createElement("header");
  const name = document.createElement("strong");
  const badge = document.createElement("span");
  const attending = item.attendance === "attending";
  card.className = "wish-card";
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

async function loadWishes({ append = false } = {}) {
  if (append && nextPage === null) return;
  activeRead?.abort();
  activeRead = new AbortController();
  const { signal } = activeRead;
  refreshButton.disabled = moreButton.disabled = true;
  if (!list.childElementCount) feedback.textContent = "Memuat buku ucapan…";

  try {
    const response = await fetch(append ? `${endpoint}?before=${nextPage}` : endpoint, { signal });
    if (!response.ok) throw new Error();
    const { items, next } = await response.json();
    if (signal.aborted) return;
    const cards = items.map(wishCard);
    if (append) list.append(...cards);
    else list.replaceChildren(...cards);
    nextPage = next;
    moreButton.hidden = nextPage === null;
    feedback.textContent = list.childElementCount ? "" : "Belum ada ucapan. Jadilah yang pertama mengirim doa.";
  } catch {
    if (!signal.aborted) feedback.textContent = "Buku ucapan belum bisa dimuat. Silakan coba lagi.";
  } finally {
    if (!signal.aborted) refreshButton.disabled = moreButton.disabled = false;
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
    list.prepend(wishCard(item));
    form.reset();
    guestCount.disabled = false;
    status.dataset.state = "saved";
    status.textContent = "Konfirmasi tersimpan. Terima kasih!";
    document.getElementById("wishesWallTitle").focus({ preventScroll: true });
    wall.scrollIntoView();
    await loadWishes();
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
loadWishes();
