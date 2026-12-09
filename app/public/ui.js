(function () {
  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      const text = button.getAttribute("data-copy") || "";
      try {
        await navigator.clipboard.writeText(text);
        button.dataset.label = button.dataset.label || button.textContent;
        button.textContent = "Copied";
        setTimeout(() => { button.textContent = button.dataset.label; }, 1600);
      } catch {
        button.textContent = "Copy it by hand";
      }
    });
  });
  document.querySelectorAll("[data-print]").forEach((button) => {
    button.addEventListener("click", () => window.print());
  });
  document.querySelectorAll("[data-insert]").forEach((button) => {
    button.addEventListener("click", () => {
      const area = button.closest("form")?.querySelector("textarea");
      if (!area) return;
      const token = button.getAttribute("data-insert") || "";
      const start = area.selectionStart || area.value.length;
      const end = area.selectionEnd || start;
      area.value = area.value.slice(0, start) + token + area.value.slice(end);
      area.focus();
    });
  });
})();
