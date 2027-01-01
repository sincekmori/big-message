(() => {
  "use strict";

  // The smallest font size in px. Text that does not fit at this size scrolls.
  const MIN_FONT_SIZE = 24;
  // How long typing has to pause, in ms, before the URL is updated.
  const URL_SYNC_DELAY = 300;
  // How long the copy button shows the check icon, in ms.
  const COPIED_DURATION = 2000;
  // How long the hint stays in one language, in ms.
  const HINT_DURATION = 2000;
  // The visual viewport has to be this much shorter than the window, in px, to count as an open keyboard.
  const KEYBOARD_MIN_HEIGHT = 100;
  const STORAGE_PREFIX = "big-message:";
  const TOLERANCE = 0.01;

  // The page has no language of its own, so the hint takes turns in all of these.
  // English and Japanese come first, and the others follow by their number of internet users.
  // A zero-width space marks where a phrase without spaces may wrap.
  const HINTS = [
    ["en", "Type a message"],
    ["ja", "メッセージを\u200b入力"],
    ["zh-Hans", "输入\u200b消息"],
    ["es", "Escribe un mensaje"],
    ["ar", "اكتب رسالة"],
    ["id", "Ketik pesan"],
    ["pt-BR", "Digite uma mensagem"],
    ["fr", "Écrivez un message"],
    ["ru", "Введите сообщение"],
    ["de", "Nachricht schreiben"],
    ["vi", "Nhập tin nhắn"],
    ["tr", "Mesaj yaz"],
    ["fa", "پیام بنویسید"],
    ["th", "พิมพ์ข้อความ"],
    ["it", "Scrivi un messaggio"],
    ["ko", "메시지 입력"],
    ["pl", "Napisz wiadomość"],
    ["zh-Hant", "輸入\u200b訊息"],
    ["he", "הקלידו הודעה"],
  ];

  const root = document.documentElement;
  const stage = document.getElementById("stage");
  const frame = document.getElementById("frame");
  const message = document.getElementById("message");
  const hint = document.getElementById("hint");
  const copyButton = document.getElementById("copy");
  const status = document.getElementById("status");
  const fallback = document.getElementById("fallback");
  const fallbackUrl = document.getElementById("fallback-url");
  const themeButtons = document.querySelectorAll("[data-theme-option]");

  // app.js sits next to the page, so its folder is the address of the page.
  const shareBase = new URL(".", document.currentScript.src);

  function save(key, value) {
    try {
      if (value === null) localStorage.removeItem(STORAGE_PREFIX + key);
      else localStorage.setItem(STORAGE_PREFIX + key, value);
    } catch (error) {
      // Without storage, the choice lasts for as long as the page is open.
    }
  }

  // ---- Message text ----

  // Browsers disagree on how a line break typed into the element is stored:
  // as "\n", as <br>, or as a new block element. This reads all three the same way.
  function serialize(node) {
    let text = "";
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        text += child.data;
      } else if (child.nodeName === "BR") {
        text += "\n";
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const isBlock = child.nodeName === "DIV" || child.nodeName === "P";
        if (isBlock && text && !text.endsWith("\n")) text += "\n";
        text += serialize(child);
        if (isBlock && !text.endsWith("\n")) text += "\n";
      }
    }
    return text;
  }

  // Line breaks at the end are dropped: browsers add one there while editing, and it is not part of the message.
  function currentMessage() {
    return serialize(message).replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  }

  function query(text, rest) {
    const parts = [];
    if (text) parts.push("message=" + encodeURIComponent(text.toWellFormed()));
    if (rest) parts.push(rest);
    return parts.length ? "?" + parts.join("&") : "";
  }

  // ---- Font size ----

  // Finds the largest font size at which the text fits the frame in both width and height.
  // A word that is too wide makes its box wider than the frame, so one size check covers both.
  function fit() {
    const isEmpty = currentMessage() === "";
    // Measuring turns scrolling off for a moment, so remember how far a long text was scrolled.
    const scrolled = frame.scrollTop;
    stage.classList.toggle("is-empty", isEmpty);
    stage.classList.remove("is-breaking", "is-overflowing");
    // An empty message is sized like the hint, so that the caret matches the hint.
    const target = isEmpty ? hint : message;
    const bounds = frame.getBoundingClientRect();
    const fits = (size) => {
      frame.style.setProperty("--size", size + "px");
      const box = target.getBoundingClientRect();
      return box.width <= bounds.width + TOLERANCE && box.height <= bounds.height + TOLERANCE;
    };

    if (!fits(MIN_FONT_SIZE)) {
      // Stay at the smallest size: let a word that is too wide break, then scroll if the text is still too tall.
      if (target.getBoundingClientRect().width > bounds.width + TOLERANCE) stage.classList.add("is-breaking");
      if (target.getBoundingClientRect().height > bounds.height + TOLERANCE) {
        stage.classList.add("is-overflowing");
        frame.scrollTop = scrolled;
      }
      return;
    }

    let low = MIN_FONT_SIZE;
    let high = Math.max(MIN_FONT_SIZE, bounds.height);
    while (high - low > 0.25) {
      const middle = (low + high) / 2;
      if (fits(middle)) low = middle;
      else high = middle;
    }
    frame.style.setProperty("--size", low + "px");
  }

  // ---- Editing ----

  let isComposing = false;
  let hasUnsyncedInput = false;
  let syncTimer = 0;

  function syncUrl() {
    clearTimeout(syncTimer);
    if (isComposing || !hasUnsyncedInput) return;
    hasUnsyncedInput = false;
    const text = currentMessage();
    const others = new URLSearchParams(location.search);
    others.delete("message");
    try {
      history.replaceState(history.state, "", location.pathname + query(text, others.toString()) + location.hash);
    } catch (error) {
      // Some browsers refuse a URL that is too long or updates that come too often. The message stays editable.
    }
  }

  function scheduleSync() {
    hasUnsyncedInput = true;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncUrl, URL_SYNC_DELAY);
  }

  // Pins the stage to the visual viewport while an on-screen keyboard covers part of the page.
  function syncViewport() {
    const viewport = window.visualViewport;
    const keyboardIsOpen =
      viewport &&
      stage.classList.contains("is-editing") &&
      Math.abs(viewport.scale - 1) < 0.01 &&
      window.innerHeight - viewport.height > KEYBOARD_MIN_HEIGHT;
    if (keyboardIsOpen) {
      stage.style.setProperty("--viewport-height", viewport.height + "px");
      stage.style.setProperty("--viewport-top", viewport.pageTop - stage.offsetTop + "px");
    } else {
      stage.style.removeProperty("--viewport-height");
      stage.style.removeProperty("--viewport-top");
    }
    fit();
  }

  function startEditing() {
    message.focus();
    const range = document.createRange();
    range.selectNodeContents(message);
    range.collapse(false);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  message.addEventListener("focus", () => {
    stage.classList.add("is-editing");
    syncViewport();
  });

  message.addEventListener("blur", () => {
    stage.classList.remove("is-editing");
    isComposing = false;
    syncUrl();
    // Editing is over, so it is now safe to replace what the browser left behind with one plain text node.
    const text = currentMessage();
    const isPlain = message.childNodes.length <= 1 && message.childElementCount === 0;
    if (!isPlain || message.textContent !== text) message.textContent = text;
    syncViewport();
  });

  message.addEventListener("compositionstart", () => {
    isComposing = true;
  });

  message.addEventListener("compositionend", () => {
    isComposing = false;
    scheduleSync();
  });

  // Only the font size changes here. The text is never rewritten while it is being edited,
  // because that would break the conversion of an input method editor.
  message.addEventListener("input", () => {
    fit();
    scheduleSync();
  });

  message.addEventListener("keydown", (event) => {
    // An input method editor uses Escape to cancel its own conversion.
    if (event.key === "Escape" && !event.isComposing) message.blur();
  });

  // A click on the frame around the text starts editing, or ends it when editing is already going on.
  let wasEditing = false;
  frame.addEventListener("pointerdown", () => {
    wasEditing = stage.classList.contains("is-editing");
  });
  frame.addEventListener("click", (event) => {
    if (message.contains(event.target)) return;
    if (wasEditing) message.blur();
    else startEditing();
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewport);
    window.visualViewport.addEventListener("scroll", syncViewport);
  }
  window.addEventListener("scroll", () => {
    if (stage.style.getPropertyValue("--viewport-height")) syncViewport();
  });

  // ---- Copy ----

  let copiedTimer = 0;

  copyButton.addEventListener("click", async () => {
    // Read from the page, not from the address bar, so that text typed a moment ago is included.
    const url = shareBase.origin + shareBase.pathname + query(currentMessage(), "");
    try {
      await navigator.clipboard.writeText(url);
    } catch (error) {
      fallbackUrl.value = url;
      fallback.showPopover();
      fallbackUrl.focus();
      fallbackUrl.select();
      fallbackUrl.setSelectionRange(0, url.length);
      return;
    }
    clearTimeout(copiedTimer);
    copyButton.classList.add("is-copied");
    status.textContent = status.dataset.copied;
    copiedTimer = setTimeout(() => {
      copyButton.classList.remove("is-copied");
      status.textContent = "";
    }, COPIED_DURATION);
  });

  // ---- Theme ----

  function showTheme(theme) {
    if (theme === "system") delete root.dataset.theme;
    else root.dataset.theme = theme;
    for (const button of themeButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.themeOption === theme));
    }
  }

  for (const button of themeButtons) {
    button.addEventListener("click", () => {
      const theme = button.dataset.themeOption;
      showTheme(theme);
      save("theme", theme === "system" ? null : theme);
    });
  }

  // ---- Hint ----

  let hintIndex = 0;

  setInterval(() => {
    // The hint stands still while editing, because the caret takes its size from the hint.
    if (!stage.classList.contains("is-empty") || stage.classList.contains("is-editing")) return;
    hintIndex = (hintIndex + 1) % HINTS.length;
    [hint.lang, hint.textContent] = HINTS[hintIndex];
    fit();
    hint.animate({ opacity: [0, 1] }, 300);
  }, HINT_DURATION);

  // ---- Start ----

  const initial = new URLSearchParams(location.search).get("message") ?? "";
  message.textContent = initial.replace(/\r\n?/g, "\n");
  showTheme(root.dataset.theme ?? "system");
  fit();

  // Covers window resizes, rotation, and the frame changing height when the keyboard opens.
  new ResizeObserver(fit).observe(frame, { box: "border-box" });
  window.addEventListener("resize", fit);
})();
