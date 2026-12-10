const STORAGE_KEY = "simple-diary-calendar:v2";
const LEGACY_STORAGE_KEY = "simple-diary-calendar:v1";
const MAX_IMAGES_PER_DAY = 6;
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const MAX_IMAGE_SIDE = 1400;

const calendarGrid = document.querySelector("#calendarGrid");
const monthLabel = document.querySelector("#monthLabel");
const monthCount = document.querySelector("#monthCount");
const savedCount = document.querySelector("#savedCount");
const selectedDateTitle = document.querySelector("#selectedDateTitle");
const entryText = document.querySelector("#entryText");
const wordCount = document.querySelector("#wordCount");
const saveStatus = document.querySelector("#saveStatus");
const recentList = document.querySelector("#recentList");
const recentHint = document.querySelector("#recentHint");
const imageInput = document.querySelector("#imageInput");
const imageGrid = document.querySelector("#imageGrid");
const today = new Date();
let currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
let selectedDate = formatDate(today);
let entries = loadEntries();
let saveTimer = null;

document.querySelector("#prevMonth").addEventListener("click", () => {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1);
  render();
});

document.querySelector("#nextMonth").addEventListener("click", () => {
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
  render();
});

document.querySelector("#todayButton").addEventListener("click", () => {
  selectedDate = formatDate(today);
  currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  render();
});

document.querySelector("#saveButton").addEventListener("click", () => {
  saveSelectedEntry("已保存");
});

document.querySelector("#deleteButton").addEventListener("click", () => {
  const entry = getEntry(selectedDate);

  if (!hasEntryContent(entry) && !entryText.value.trim()) {
    setStatus("没有可删除的内容");
    return;
  }

  delete entries[selectedDate];
  entryText.value = "";
  updateWordCount();
  persistEntries();
  setStatus("已删除");
  renderCalendar();
  renderImages();
  renderRecentList();
});

entryText.addEventListener("input", () => {
  updateWordCount();
  setStatus("正在编辑");
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => saveSelectedEntry("已自动保存"), 650);
});

imageInput.addEventListener("change", async () => {
  await addImages(Array.from(imageInput.files || []));
  imageInput.value = "";
});

document.addEventListener("keydown", (event) => {
  const isSaveShortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s";

  if (isSaveShortcut) {
    event.preventDefault();
    saveSelectedEntry("已保存");
  }
});

window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) {
    entries = loadEntries();
    render();
  }
});

function render() {
  renderCalendar();
  renderEditor();
  renderImages();
  renderRecentList();
}

function renderCalendar() {
  calendarGrid.innerHTML = "";
  monthLabel.textContent = formatMonth(currentMonth);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);

  for (let index = 0; index < 42; index += 1) {
    const cellDate = new Date(gridStart);
    cellDate.setDate(gridStart.getDate() + index);
    calendarGrid.appendChild(createDayCell(cellDate, month));
  }

  const monthEntryCount = getMonthEntries(year, month).length;
  monthCount.textContent = `本月 ${monthEntryCount} 天有记录`;
  savedCount.textContent = `总计 ${Object.keys(entries).length} 篇`;
}

function createDayCell(date, visibleMonth) {
  const dateKey = formatDate(date);
  const entry = getEntry(dateKey);
  const button = document.createElement("button");
  const top = document.createElement("span");
  const number = document.createElement("span");

  button.type = "button";
  button.className = "day-cell";
  button.setAttribute("aria-label", `${formatFullDate(date)}${hasEntryContent(entry) ? "，有记录" : ""}`);
  button.dataset.date = dateKey;

  if (date.getMonth() !== visibleMonth) button.classList.add("is-muted");
  if (dateKey === selectedDate) button.classList.add("is-selected");
  if (dateKey === formatDate(today)) button.classList.add("is-today");
  if (hasEntryContent(entry)) button.classList.add("has-entry");

  top.className = "day-top";
  number.className = "day-number";
  number.textContent = String(date.getDate());
  top.appendChild(number);

  const markers = document.createElement("span");
  markers.className = "day-markers";

  if (entry.text) markers.appendChild(makeMarker("entry-dot", "文字记录"));
  if (entry.images.length) markers.appendChild(makeMarker("image-dot", "图片"));

  if (markers.children.length) top.appendChild(markers);
  button.appendChild(top);

  if (hasEntryContent(entry)) {
    const preview = document.createElement("span");
    preview.className = "entry-preview";
    preview.textContent = entry.text ? makePreview(entry.text) : `${entry.images.length} 张图片`;
    button.appendChild(preview);
  }

  button.addEventListener("click", () => {
    selectedDate = dateKey;
    currentMonth = new Date(date.getFullYear(), date.getMonth(), 1);
    render();
  });

  return button;
}

function renderEditor() {
  const date = parseDate(selectedDate);
  const entry = getEntry(selectedDate);
  selectedDateTitle.textContent = formatFullDate(date);
  entryText.value = entry.text;
  updateWordCount();
  setStatus(hasEntryContent(entry) ? "已载入" : "空白记录");
}

function renderImages() {
  const entry = getEntry(selectedDate);
  imageGrid.innerHTML = "";

  if (!entry.images.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "还没有添加图片。";
    imageGrid.appendChild(empty);
    return;
  }

  entry.images.forEach((image) => {
    const item = document.createElement("div");
    const img = document.createElement("img");
    const remove = document.createElement("button");

    item.className = "image-item";
    img.src = image.dataUrl;
    img.alt = image.name || "日记图片";
    remove.className = "remove-image";
    remove.type = "button";
    remove.setAttribute("aria-label", "删除图片");
    remove.textContent = "×";
    remove.addEventListener("click", () => removeImage(image.id));

    item.append(img, remove);
    imageGrid.appendChild(item);
  });
}

function renderRecentList() {
  const monthEntries = getMonthEntries(currentMonth.getFullYear(), currentMonth.getMonth());
  recentList.innerHTML = "";
  recentHint.textContent = monthEntries.length ? "点击可跳转" : "暂无内容";

  if (!monthEntries.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "这个月还没有记录。选一天，写下第一句。";
    recentList.appendChild(empty);
    return;
  }

  monthEntries.forEach(([dateKey, entry]) => {
    const item = document.createElement("button");
    const date = document.createElement("span");
    const text = document.createElement("span");

    item.type = "button";
    item.className = "recent-item";
    if (dateKey === selectedDate) item.classList.add("is-active");

    date.className = "recent-date";
    date.textContent = dateKey.slice(8);

    text.className = "recent-text";
    text.textContent = entry.text ? makePreview(entry.text) : `${entry.images.length} 张图片`;

    item.append(date, text);
    item.addEventListener("click", () => {
      selectedDate = dateKey;
      render();
    });

    recentList.appendChild(item);
  });
}

async function addImages(files) {
  if (!files.length) return;

  const entry = ensureEntry(selectedDate);
  const slotsLeft = MAX_IMAGES_PER_DAY - entry.images.length;
  const acceptedFiles = files.slice(0, Math.max(0, slotsLeft));

  if (!slotsLeft) {
    setStatus("这天最多 6 张图片");
    return;
  }

  setStatus("正在处理图片");

  for (const file of acceptedFiles) {
    if (!file.type.startsWith("image/")) continue;
    if (file.size > MAX_IMAGE_SIZE) {
      setStatus(`${file.name} 超过 8MB`);
      continue;
    }

    try {
      const image = await makeImageEntry(file);
      entry.images.push(image);
    } catch {
      setStatus(`${file.name} 处理失败`);
    }
  }

  saveEntryObject(selectedDate, entry, "图片已保存");
  renderCalendar();
  renderImages();
  renderRecentList();
}

function removeImage(imageId) {
  const entry = ensureEntry(selectedDate);
  entry.images = entry.images.filter((image) => image.id !== imageId);
  saveEntryObject(selectedDate, entry, "图片已删除");
  renderCalendar();
  renderImages();
  renderRecentList();
}

function saveSelectedEntry(message) {
  const entry = ensureEntry(selectedDate);
  entry.text = entryText.value.trim();
  saveEntryObject(selectedDate, entry, message);
  renderCalendar();
  renderRecentList();
}

function saveEntryObject(dateKey, entry, message) {
  const normalized = normalizeEntry(entry);
  normalized.updatedAt = new Date().toISOString();

  if (hasEntryContent(normalized)) {
    entries[dateKey] = normalized;
  } else {
    delete entries[dateKey];
  }

  persistEntries();
  setStatus(message);
}

function makeMarker(className, label) {
  const marker = document.createElement("span");
  marker.className = className;
  marker.title = label;
  return marker;
}

function getEntry(dateKey) {
  return normalizeEntry(entries[dateKey]);
}

function ensureEntry(dateKey) {
  entries[dateKey] = getEntry(dateKey);
  return entries[dateKey];
}

function normalizeEntry(entry) {
  if (!entry || typeof entry !== "object") {
    return { text: "", images: [], advice: null, updatedAt: null };
  }

  return {
    text: typeof entry.text === "string" ? entry.text : "",
    images: Array.isArray(entry.images) ? entry.images.filter((image) => image?.dataUrl) : [],
    advice: entry.advice?.text ? entry.advice : null,
    updatedAt: entry.updatedAt || null,
  };
}

function hasEntryContent(entry) {
  return Boolean(entry.text || entry.images.length);
}

function getMonthEntries(year, month) {
  return Object.entries(entries)
    .map(([dateKey, entry]) => [dateKey, normalizeEntry(entry)])
    .filter(([dateKey, entry]) => {
      const date = parseDate(dateKey);
      return date.getFullYear() === year && date.getMonth() === month && hasEntryContent(entry);
    })
    .sort(([left], [right]) => left.localeCompare(right));
}

function loadEntries() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && typeof saved === "object") return normalizeEntries(saved);

    const legacy = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY) || "{}");
    const migrated = normalizeEntries(legacy);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
    return migrated;
  } catch {
    return {};
  }
}

function normalizeEntries(rawEntries) {
  return Object.fromEntries(
    Object.entries(rawEntries || {}).map(([dateKey, entry]) => [dateKey, normalizeEntry(entry)]),
  );
}

function persistEntries() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function setStatus(text) {
  saveStatus.textContent = text;
}

function updateWordCount() {
  const count = countDiaryWords(entryText.value);
  wordCount.textContent = `${count} 字`;
}

function countDiaryWords(text) {
  const chineseChars = text.match(/[\u3400-\u9fff]/g) || [];
  const latinWords = text
    .replace(/[\u3400-\u9fff]/g, " ")
    .trim()
    .match(/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*/g) || [];

  return chineseChars.length + latinWords.length;
}

function makePreview(text) {
  return text.replace(/\s+/g, " ").trim() || "空白记录";
}

function makeImageEntry(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      resizeImage(String(reader.result), file.name)
        .then((dataUrl) => {
          resolve({
            id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
            name: file.name,
            dataUrl,
            createdAt: new Date().toISOString(),
          });
        })
        .catch(reject);
    };
    reader.readAsDataURL(file);
  });
}

function resizeImage(dataUrl, name) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = reject;
    image.onload = () => {
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");

      canvas.width = width;
      canvas.height = height;
      context.drawImage(image, 0, 0, width, height);

      const extension = name.toLowerCase().split(".").pop();
      const keepPng = extension === "png" && dataUrl.length < 700000;
      resolve(canvas.toDataURL(keepPng ? "image/png" : "image/jpeg", 0.82));
    };
    image.src = dataUrl;
  });
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDate(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatMonth(date) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月`;
}

function formatFullDate(date) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(date);
}

render();
