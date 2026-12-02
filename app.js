import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { db, isFirebaseConfigured } from "./firebase-config.js";

const PRIORITIES = {
  favorito: { label: "Favorito", icon: "★", rank: 1 },
  me_encantaria: { label: "Me encantaría", icon: "✿", rank: 2 },
  idea: { label: "Idea", icon: "✦", rank: 3 },
};

const state = {
  gifts: [],
  filter: "all",
  search: "",
  sort: "recent",
  isLoaded: false,
  pendingDeleteId: null,
};

// Elementos principales
const formEl = document.getElementById("gift-form");
const nameInput = document.getElementById("gift-name");
const descInput = document.getElementById("gift-description");
const linkInput = document.getElementById("gift-link");
const submitBtn = document.getElementById("submit-gift-btn");

const nameError = document.getElementById("gift-name-error");
const descError = document.getElementById("gift-description-error");
const linkError = document.getElementById("gift-link-error");
const nameCount = document.getElementById("gift-name-count");
const descCount = document.getElementById("gift-description-count");

const statTotal = document.getElementById("stat-total");
const statFavorites = document.getElementById("stat-favorites");
const syncBadge = document.getElementById("sync-status");
const syncText = document.getElementById("sync-status-text");

const searchInput = document.getElementById("search-input");
const sortSelect = document.getElementById("sort-select");
const filterChips = Array.from(document.querySelectorAll(".filter-chip"));
const countAll = document.getElementById("count-all");
const countFavorito = document.getElementById("count-favorito");
const countMeEncantaria = document.getElementById("count-me_encantaria");
const countIdea = document.getElementById("count-idea");

const loadingState = document.getElementById("loading-state");
const emptyState = document.getElementById("empty-state");
const filteredEmptyState = document.getElementById("filtered-empty-state");
const giftsGrid = document.getElementById("gifts-grid");
const emptyCtaBtn = document.getElementById("empty-cta-btn");
const resetFiltersBtn = document.getElementById("reset-filters-btn");

// Modal de edición
const editModal = document.getElementById("edit-modal");
const editForm = document.getElementById("edit-form");
const editIdInput = document.getElementById("edit-gift-id");
const editNameInput = document.getElementById("edit-name");
const editDescInput = document.getElementById("edit-description");
const editLinkInput = document.getElementById("edit-link");
const editNameError = document.getElementById("edit-name-error");
const editDescError = document.getElementById("edit-description-error");
const editLinkError = document.getElementById("edit-link-error");
const editNameCount = document.getElementById("edit-name-count");
const editDescCount = document.getElementById("edit-description-count");
const saveEditBtn = document.getElementById("save-edit-btn");
const closeEditModalBtn = document.getElementById("close-edit-modal");
const cancelEditBtn = document.getElementById("cancel-edit-btn");

// Modal de eliminación
const deleteModal = document.getElementById("delete-modal");
const deleteGiftNameEl = document.getElementById("delete-gift-name");
const closeDeleteModalBtn = document.getElementById("close-delete-modal");
const cancelDeleteBtn = document.getElementById("cancel-delete-btn");
const confirmDeleteBtn = document.getElementById("confirm-delete-btn");

const toastContainer = document.getElementById("toast-container");

function showToast(message, isError = false) {
  const toast = document.createElement("div");
  toast.className = isError ? "toast is-error" : "toast";
  toast.textContent = message;
  toastContainer.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, 3600);
}

function setSyncState(mode, text) {
  syncBadge.classList.remove("is-online", "is-error");
  if (mode === "online") {
    syncBadge.classList.add("is-online");
  } else if (mode === "error") {
    syncBadge.classList.add("is-error");
  }
  syncText.textContent = text;
}

function updateCharCounter(input, counterEl, max) {
  counterEl.textContent = `${input.value.length} / ${max}`;
}

function normalizeUrl(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: "" };
  }

  let candidate = trimmed;
  if (/^www\./i.test(candidate)) {
    candidate = `https://${candidate}`;
  } else if (!/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  if (candidate.length > 500) {
    return { valid: false, error: "El enlace no puede superar 500 caracteres." };
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { valid: false, error: "Usa un enlace válido que empiece con http:// o https://." };
    }
    if (!parsed.hostname || !parsed.hostname.includes(".")) {
      return { valid: false, error: "Ingresa una dirección web válida (ej. https://tienda.com)." };
    }
    return { valid: true, value: parsed.toString() };
  } catch {
    return { valid: false, error: "El formato del enlace no es válido." };
  }
}

function validateGiftFields({ nameInputEl, descInputEl, linkInputEl, nameErrEl, descErrEl, linkErrEl }) {
  let ok = true;
  nameErrEl.textContent = "";
  descErrEl.textContent = "";
  linkErrEl.textContent = "";
  nameInputEl.classList.remove("is-invalid");
  descInputEl.classList.remove("is-invalid");
  linkInputEl.classList.remove("is-invalid");

  const cleanName = nameInputEl.value.trim();
  const cleanDesc = descInputEl.value.trim();

  if (!cleanName) {
    nameErrEl.textContent = "Escribe el nombre del regalo.";
    nameInputEl.classList.add("is-invalid");
    ok = false;
  } else if (cleanName.length > 120) {
    nameErrEl.textContent = "El nombre no puede superar 120 caracteres.";
    nameInputEl.classList.add("is-invalid");
    ok = false;
  }

  if (cleanDesc.length > 600) {
    descErrEl.textContent = "La descripción no puede superar 600 caracteres.";
    descInputEl.classList.add("is-invalid");
    ok = false;
  }

  const urlCheck = normalizeUrl(linkInputEl.value);
  if (!urlCheck.valid) {
    linkErrEl.textContent = urlCheck.error;
    linkInputEl.classList.add("is-invalid");
    ok = false;
  }

  return ok
    ? { valid: true, name: cleanName, description: cleanDesc, link: urlCheck.value }
    : { valid: false };
}

function getSelectedRadioValue(radioName, fallback = "favorito") {
  const checked = document.querySelector(`input[name="${radioName}"]:checked`);
  return checked && PRIORITIES[checked.value] ? checked.value : fallback;
}

function setSelectedRadioValue(radioName, value) {
  const radios = document.querySelectorAll(`input[name="${radioName}"]`);
  radios.forEach((radio) => {
    radio.checked = radio.value === value;
  });
}

function formatDate(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") {
    return "Recién añadido";
  }
  const date = timestamp.toDate();
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
  }).format(date);
}

function extractDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "enlace";
  }
}

function getCreatedMillis(gift) {
  if (gift.createdAt && typeof gift.createdAt.toMillis === "function") {
    return gift.createdAt.toMillis();
  }
  return Date.now();
}

function getFilteredAndSortedGifts() {
  const term = state.search.trim().toLowerCase();

  const filtered = state.gifts.filter((gift) => {
    const matchesFilter = state.filter === "all" || gift.priority === state.filter;
    if (!matchesFilter) return false;
    if (!term) return true;
    const haystack = `${gift.name} ${gift.description || ""}`.toLowerCase();
    return haystack.includes(term);
  });

  const sorted = [...filtered];
  if (state.sort === "priority") {
    sorted.sort((a, b) => {
      const rankDiff = (PRIORITIES[a.priority]?.rank || 9) - (PRIORITIES[b.priority]?.rank || 9);
      if (rankDiff !== 0) return rankDiff;
      return getCreatedMillis(b) - getCreatedMillis(a);
    });
  } else if (state.sort === "alpha") {
    sorted.sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
  } else {
    sorted.sort((a, b) => getCreatedMillis(b) - getCreatedMillis(a));
  }

  return sorted;
}

function updateStatsAndCounts() {
  const counts = { all: state.gifts.length, favorito: 0, me_encantaria: 0, idea: 0 };
  for (const gift of state.gifts) {
    if (counts[gift.priority] !== undefined) {
      counts[gift.priority] += 1;
    }
  }

  statTotal.textContent = String(counts.all);
  statFavorites.textContent = String(counts.favorito);
  countAll.textContent = String(counts.all);
  countFavorito.textContent = String(counts.favorito);
  countMeEncantaria.textContent = String(counts.me_encantaria);
  countIdea.textContent = String(counts.idea);
}

function createGiftCard(gift, displayIndex) {
  const card = document.createElement("article");
  card.className = "gift-card";

  // Cabecera de tarjeta
  const top = document.createElement("div");
  top.className = "gift-card-top";

  const code = document.createElement("span");
  code.className = "specimen-code";
  code.textContent = `N.º ${String(displayIndex).padStart(2, "0")}`;

  const priorityMeta = PRIORITIES[gift.priority] || PRIORITIES.idea;
  const badge = document.createElement("span");
  badge.className = `priority-badge badge-${gift.priority}`;
  badge.textContent = `${priorityMeta.icon} ${priorityMeta.label}`;

  top.append(code, badge);

  // Cuerpo de tarjeta
  const body = document.createElement("div");
  body.className = "gift-card-body";

  const title = document.createElement("h3");
  title.className = "gift-title";
  title.textContent = gift.name;

  const desc = document.createElement("p");
  if (gift.description) {
    desc.className = "gift-description";
    desc.textContent = gift.description;
  } else {
    desc.className = "gift-description gift-description-muted";
    desc.textContent = "Sin referencia adicional.";
  }

  body.append(title, desc);

  // Pie de tarjeta
  const footer = document.createElement("div");
  footer.className = "gift-card-footer";

  if (gift.link) {
    const linkEl = document.createElement("a");
    linkEl.className = "gift-link-btn";
    linkEl.href = gift.link;
    linkEl.target = "_blank";
    linkEl.rel = "noopener noreferrer";

    const linkLabel = document.createElement("span");
    linkLabel.textContent = "Ver referencia ↗";

    const linkDomain = document.createElement("span");
    linkDomain.className = "gift-link-domain";
    linkDomain.textContent = extractDomain(gift.link);

    linkEl.append(linkLabel, linkDomain);
    footer.appendChild(linkEl);
  }

  const actionsRow = document.createElement("div");
  actionsRow.className = "gift-actions";

  const dateEl = document.createElement("span");
  dateEl.className = "gift-date";
  dateEl.textContent = formatDate(gift.createdAt);

  const actionBtns = document.createElement("div");
  actionBtns.className = "gift-action-buttons";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "card-action-btn";
  editBtn.textContent = "Editar";
  editBtn.addEventListener("click", () => openEditModal(gift));

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "card-action-btn is-danger";
  deleteBtn.textContent = "Eliminar";
  deleteBtn.addEventListener("click", () => openDeleteModal(gift));

  actionBtns.append(editBtn, deleteBtn);
  actionsRow.append(dateEl, actionBtns);
  footer.appendChild(actionsRow);

  card.append(top, body, footer);
  return card;
}

function renderGifts() {
  updateStatsAndCounts();

  if (!state.isLoaded) {
    loadingState.classList.remove("is-hidden");
    emptyState.classList.add("is-hidden");
    filteredEmptyState.classList.add("is-hidden");
    giftsGrid.classList.add("is-hidden");
    return;
  }

  loadingState.classList.add("is-hidden");

  if (state.gifts.length === 0) {
    emptyState.classList.remove("is-hidden");
    filteredEmptyState.classList.add("is-hidden");
    giftsGrid.classList.add("is-hidden");
    giftsGrid.replaceChildren();
    return;
  }

  emptyState.classList.add("is-hidden");
  const visible = getFilteredAndSortedGifts();

  if (visible.length === 0) {
    filteredEmptyState.classList.remove("is-hidden");
    giftsGrid.classList.add("is-hidden");
    giftsGrid.replaceChildren();
    return;
  }

  filteredEmptyState.classList.add("is-hidden");
  giftsGrid.classList.remove("is-hidden");

  const fragment = document.createDocumentFragment();
  visible.forEach((gift, index) => {
    fragment.appendChild(createGiftCard(gift, index + 1));
  });
  giftsGrid.replaceChildren(fragment);
}

// Modales
function openEditModal(gift) {
  editIdInput.value = gift.id;
  editNameInput.value = gift.name || "";
  editDescInput.value = gift.description || "";
  editLinkInput.value = gift.link || "";
  setSelectedRadioValue("edit-priority", gift.priority || "favorito");

  editNameError.textContent = "";
  editDescError.textContent = "";
  editLinkError.textContent = "";
  editNameInput.classList.remove("is-invalid");
  editDescInput.classList.remove("is-invalid");
  editLinkInput.classList.remove("is-invalid");

  updateCharCounter(editNameInput, editNameCount, 120);
  updateCharCounter(editDescInput, editDescCount, 600);

  editModal.classList.remove("is-hidden");
  editNameInput.focus();
}

function closeEditModal() {
  editModal.classList.add("is-hidden");
}

function openDeleteModal(gift) {
  state.pendingDeleteId = gift.id;
  deleteGiftNameEl.textContent = `"${gift.name}"`;
  deleteModal.classList.remove("is-hidden");
  confirmDeleteBtn.focus();
}

function closeDeleteModal() {
  state.pendingDeleteId = null;
  deleteModal.classList.add("is-hidden");
}

// Eventos del formulario principal
nameInput.addEventListener("input", () => updateCharCounter(nameInput, nameCount, 120));
descInput.addEventListener("input", () => updateCharCounter(descInput, descCount, 600));
editNameInput.addEventListener("input", () => updateCharCounter(editNameInput, editNameCount, 120));
editDescInput.addEventListener("input", () => updateCharCounter(editDescInput, editDescCount, 600));

formEl.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isFirebaseConfigured || !db) {
    showToast("La base de datos en la nube aún no está configurada.", true);
    return;
  }

  const check = validateGiftFields({
    nameInputEl: nameInput,
    descInputEl: descInput,
    linkInputEl: linkInput,
    nameErrEl: nameError,
    descErrEl: descError,
    linkErrEl: linkError,
  });

  if (!check.valid) return;

  const priority = getSelectedRadioValue("priority", "favorito");
  submitBtn.disabled = true;

  try {
    await addDoc(collection(db, "gifts"), {
      name: check.name,
      description: check.description,
      link: check.link,
      priority,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    formEl.reset();
    setSelectedRadioValue("priority", "favorito");
    updateCharCounter(nameInput, nameCount, 120);
    updateCharCounter(descInput, descCount, 600);
    showToast("Regalo añadido a la lista.");
  } catch (error) {
    console.error("Error al guardar regalo:", error);
    showToast("No se pudo guardar el regalo. Inténtalo de nuevo.", true);
  } finally {
    submitBtn.disabled = false;
  }
});

// Eventos del modal de edición
editForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const giftId = editIdInput.value;
  if (!giftId || !db) return;

  const check = validateGiftFields({
    nameInputEl: editNameInput,
    descInputEl: editDescInput,
    linkInputEl: editLinkInput,
    nameErrEl: editNameError,
    descErrEl: editDescError,
    linkErrEl: editLinkError,
  });

  if (!check.valid) return;

  const priority = getSelectedRadioValue("edit-priority", "favorito");
  saveEditBtn.disabled = true;

  try {
    await updateDoc(doc(db, "gifts", giftId), {
      name: check.name,
      description: check.description,
      link: check.link,
      priority,
      updatedAt: serverTimestamp(),
    });

    closeEditModal();
    showToast("Cambios guardados.");
  } catch (error) {
    console.error("Error al actualizar regalo:", error);
    showToast("No se pudieron guardar los cambios.", true);
  } finally {
    saveEditBtn.disabled = false;
  }
});

// Eventos del modal de eliminación
confirmDeleteBtn.addEventListener("click", async () => {
  if (!state.pendingDeleteId || !db) return;
  const targetId = state.pendingDeleteId;
  confirmDeleteBtn.disabled = true;

  try {
    await deleteDoc(doc(db, "gifts", targetId));
    closeDeleteModal();
    showToast("Regalo eliminado de la lista.");
  } catch (error) {
    console.error("Error al eliminar regalo:", error);
    showToast("No se pudo eliminar el regalo.", true);
  } finally {
    confirmDeleteBtn.disabled = false;
  }
});

closeEditModalBtn.addEventListener("click", closeEditModal);
cancelEditBtn.addEventListener("click", closeEditModal);
closeDeleteModalBtn.addEventListener("click", closeDeleteModal);
cancelDeleteBtn.addEventListener("click", closeDeleteModal);

editModal.addEventListener("click", (event) => {
  if (event.target === editModal) closeEditModal();
});

deleteModal.addEventListener("click", (event) => {
  if (event.target === deleteModal) closeDeleteModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!editModal.classList.contains("is-hidden")) closeEditModal();
    if (!deleteModal.classList.contains("is-hidden")) closeDeleteModal();
  }
});

// Controles de filtro, búsqueda y orden
filterChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    state.filter = chip.dataset.filter || "all";
    filterChips.forEach((btn) => {
      const active = btn === chip;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    renderGifts();
  });
});

searchInput.addEventListener("input", () => {
  state.search = searchInput.value;
  renderGifts();
});

sortSelect.addEventListener("change", () => {
  state.sort = sortSelect.value;
  renderGifts();
});

emptyCtaBtn.addEventListener("click", () => {
  nameInput.focus();
  nameInput.scrollIntoView({ behavior: "smooth", block: "center" });
});

resetFiltersBtn.addEventListener("click", () => {
  state.filter = "all";
  state.search = "";
  searchInput.value = "";
  filterChips.forEach((btn) => {
    const active = btn.dataset.filter === "all";
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });
  renderGifts();
});

// Inicializar suscripción en tiempo real a Firestore
function startRealtimeSync() {
  if (!isFirebaseConfigured || !db) {
    state.isLoaded = true;
    setSyncState("error", "Falta configurar Firebase");
    renderGifts();
    return;
  }

  const giftsQuery = query(collection(db, "gifts"), orderBy("createdAt", "desc"));
  onSnapshot(
    giftsQuery,
    (snapshot) => {
      state.gifts = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data(),
      }));
      state.isLoaded = true;
      setSyncState("online", "Sincronizado en la nube");
      renderGifts();
    },
    (error) => {
      console.error("Error en sincronización de Firestore:", error);
      state.isLoaded = true;
      setSyncState("error", "Sin conexión con la nube");
      renderGifts();
      showToast("Error al conectar con Firestore.", true);
    }
  );
}

startRealtimeSync();
