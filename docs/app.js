(() => {
  "use strict";

  // The smallest font size in px. Text that does not fit at this size scrolls.
  const MIN_FONT_SIZE = 24;
  // How long typing has to pause, in ms, before the URL is updated.
  const URL_SYNC_DELAY = 300;
  // How long the copy button shows the check icon, in ms.
  const COPIED_DURATION = 2000;
  // The pace of the hint, in ms: the time for one letter, the zoom to its new size, the pause after a phrase,
  // and the fade before the next one.
  const HINT_LETTER_DURATION = 140;
  const HINT_ZOOM_DURATION = 100;
  const HINT_PAUSE_DURATION = 1400;
  const HINT_FADE_DURATION = 300;
  // A QR code cannot hold more characters than this.
  const QR_MAX_LENGTH = 2953;
  // The visual viewport has to be this much shorter than the window, in px, to count as an open keyboard.
  const KEYBOARD_MIN_HEIGHT = 100;
  const TOLERANCE = 0.01;

  // The page has no language of its own, so the hint types "big message" in all of these, one after another.
  // English and Japanese come first, and the others follow by their number of internet users.
  // A zero-width space marks where a phrase without spaces may wrap.
  const HINTS = [
    ["en", "Big message"],
    ["ja", "大きな\u200bメッセージ"],
    ["zh-Hans", "大字\u200b消息"],
    ["es", "Mensaje grande"],
    ["ar", "رسالة كبيرة"],
    ["id", "Pesan besar"],
    ["pt-BR", "Mensagem grande"],
    ["fr", "Grand message"],
    ["ru", "Большое сообщение"],
    ["de", "Große Nachricht"],
    ["vi", "Tin nhắn lớn"],
    ["tr", "Büyük mesaj"],
    ["fa", "پیام بزرگ"],
    ["th", "ข้อความตัวใหญ่"],
    ["it", "Messaggio grande"],
    ["ko", "큰 메시지"],
    ["pl", "Duża wiadomość"],
    ["zh-Hant", "大字\u200b訊息"],
    ["he", "הודעה גדולה"],
  ];

  const root = document.documentElement;
  const stage = document.getElementById("stage");
  const frame = document.getElementById("frame");
  const message = document.getElementById("message");
  const hint = document.getElementById("hint");
  const hintText = document.getElementById("hint-text");
  const copyButton = document.getElementById("copy");
  const qrButton = document.getElementById("show-qr");
  const qr = document.getElementById("qr");
  const qrCode = document.getElementById("qr-code");
  const rotateButton = document.getElementById("rotate");
  const status = document.getElementById("status");
  const fallback = document.getElementById("fallback");
  const fallbackUrl = document.getElementById("fallback-url");
  const themesButton = document.getElementById("show-themes");
  const themes = document.getElementById("themes");
  const themeOptions = document.querySelectorAll("[data-theme-option]");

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

  // ---- Message in the URL ----

  // The message is written in base64url, so that the URL does not give it away before someone opens it.
  // This is a surprise, not a secret: anyone who has the URL can read the message.
  function encodeMessage(text) {
    const bytes = new TextEncoder().encode(text);
    const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
    return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  }

  function decodeMessage(code) {
    try {
      const binary = atob(code.replaceAll("-", "+").replaceAll("_", "/"));
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch (error) {
      // The URL is damaged or was written by hand. Start with an empty message instead of random characters.
      return "";
    }
  }

  // Returns the URL with the message in it, or without the parameter if the message is empty.
  function withMessage(base, text) {
    const url = new URL(base);
    if (text) url.searchParams.set("message", encodeMessage(text));
    else url.searchParams.delete("message");
    return url.href;
  }

  // Reads from the page, not from the address bar, so that text typed a moment ago is included.
  function shareUrl() {
    return withMessage(new URL(".", location), currentMessage());
  }

  // ---- Font size ----

  // Finds the largest font size at which the text fits the frame in both width and height.
  // A word that is too long makes its box larger than the frame, so one size check covers both,
  // and it also covers text that is turned sideways.
  function fit() {
    const isEmpty = currentMessage() === "";
    // Measuring turns scrolling off for a moment, so remember how far a long text was scrolled.
    const { scrollLeft, scrollTop } = frame;
    hint.hidden = !isEmpty;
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
      // Stay at the smallest size: let a word that is too long break, then scroll if the text still does not fit.
      stage.classList.add("is-breaking");
      if (!fits(MIN_FONT_SIZE)) {
        stage.classList.add("is-overflowing");
        frame.scrollTo(scrollLeft, scrollTop);
      }
      return;
    }

    let low = MIN_FONT_SIZE;
    let high = bounds.height;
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
    try {
      history.replaceState(history.state, "", withMessage(location, currentMessage()));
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
      stage.classList.contains("is-editing") &&
      Math.abs(viewport.scale - 1) < 0.01 &&
      window.innerHeight - viewport.height > KEYBOARD_MIN_HEIGHT;
    if (keyboardIsOpen) {
      stage.style.setProperty("--viewport-height", viewport.height + "px");
      stage.style.setProperty("--viewport-top", viewport.pageTop + "px");
    } else {
      stage.style.removeProperty("--viewport-height");
      stage.style.removeProperty("--viewport-top");
    }
  }

  function startEditing() {
    message.focus();
    // Put the caret at the end of the text.
    getSelection().collapse(message, message.childNodes.length);
  }

  message.addEventListener("focus", () => {
    stage.classList.add("is-editing");
    // The caret takes its size from the hint, so finish the phrase instead of stopping halfway.
    typeHint(Infinity);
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
    // The text may also turn sideways again now.
    fit();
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
    checkQrLength();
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

  window.visualViewport.addEventListener("resize", syncViewport);
  window.visualViewport.addEventListener("scroll", syncViewport);
  window.addEventListener("scroll", syncViewport);

  // ---- Copy ----

  let copiedTimer = 0;

  copyButton.addEventListener("click", async () => {
    const url = shareUrl();
    try {
      await navigator.clipboard.writeText(url);
    } catch (error) {
      fallbackUrl.value = url;
      fallback.showPopover();
      fallbackUrl.focus();
      fallbackUrl.setSelectionRange(0, url.length);
      return;
    }
    clearTimeout(copiedTimer);
    copyButton.classList.add("is-copied");
    status.textContent = "Share URL copied";
    copiedTimer = setTimeout(() => {
      copyButton.classList.remove("is-copied");
      status.textContent = "";
    }, COPIED_DURATION);
  });

  // ---- QR code ----

  function checkQrLength() {
    qrButton.disabled = shareUrl().length > QR_MAX_LENGTH;
  }

  qrButton.addEventListener("click", async () => {
    // Lean QR 2.7.4, MIT License. See LICENSE-lean-qr.txt. Most visits do not need it, so it loads here.
    const { generate } = await import("./lean-qr.js");
    generate(shareUrl()).toCanvas(qrCode, { off: [255, 255, 255] });
    qr.showModal();
  });

  // A click anywhere closes the QR code.
  qr.addEventListener("click", () => qr.close());

  // ---- Rotation ----

  rotateButton.addEventListener("click", () => {
    // Some browsers keep the focus in the message when a button is tapped, and the text only turns after editing.
    message.blur();
    const isSideways = stage.classList.toggle("is-sideways");
    rotateButton.setAttribute("aria-pressed", String(isSideways));
    fit();
  });

  // ---- Theme ----

  function showTheme(theme) {
    root.dataset.theme = theme;
    for (const option of themeOptions) {
      option.setAttribute("aria-pressed", String(option.dataset.themeOption === theme));
    }
  }

  themesButton.addEventListener("click", () => themes.showModal());

  // A click anywhere closes the menu, and a click on a theme also chooses it.
  themes.addEventListener("click", () => themes.close());

  for (const option of themeOptions) {
    option.addEventListener("click", () => {
      const theme = option.dataset.themeOption;
      showTheme(theme);
      try {
        localStorage.setItem("big-message:theme", theme);
      } catch (error) {
        // Without storage, the choice lasts for as long as the page is open.
      }
    });
  }

  // ---- Hint ----

  // Split into letters as a reader sees them, so that an accent or a vowel sign is not typed on its own.
  const phrases = HINTS.map(([language, text]) => {
    const letters = Array.from(new Intl.Segmenter(language).segment(text), (letter) => letter.segment);
    return { language, letters };
  });
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let phraseIndex = 0;
  // How many letters of the phrase are on the screen.
  let typed = 0;

  function typeHint(count) {
    const { language, letters } = phrases[phraseIndex];
    typed = Math.min(count, letters.length);
    for (const animation of hintText.getAnimations()) animation.cancel();
    hint.lang = language;
    hintText.textContent = letters.slice(0, typed).join("");
    hintText.classList.toggle("is-typing", typed < letters.length);
    fit();
  }

  // Shows what the app does: someone types, and the text always fills the screen.
  function playHint() {
    const { length } = phrases[phraseIndex].letters;
    let delay = HINT_PAUSE_DURATION;
    if (hint.hidden || stage.classList.contains("is-editing")) {
      // Nobody sees the hint now, so look again later.
    } else if (typed === length) {
      hintText.animate({ opacity: [1, 0] }, { duration: HINT_FADE_DURATION, fill: "forwards" });
      phraseIndex = (phraseIndex + 1) % phrases.length;
      typed = 0;
      delay = HINT_FADE_DURATION;
    } else if (reducedMotion.matches) {
      typeHint(length);
    } else {
      const size = () => parseFloat(frame.style.getPropertyValue("--size"));
      const before = size();
      typeHint(typed + 1);
      // The size changes in steps, and the zoom makes the steps smooth.
      if (typed > 1) hintText.animate({ scale: [before / size(), 1] }, { duration: HINT_ZOOM_DURATION, easing: "ease-out" });
      if (typed < length) delay = HINT_LETTER_DURATION;
    }
    setTimeout(playHint, delay);
  }

  // ---- Start ----

  message.textContent = decodeMessage(new URLSearchParams(location.search).get("message") ?? "");
  showTheme(root.dataset.theme);
  fit();
  checkQrLength();
  playHint();

  // The size depends only on the text and the frame, so this covers window resizes, rotation, and the keyboard.
  new ResizeObserver(fit).observe(frame, { box: "border-box" });
})();
