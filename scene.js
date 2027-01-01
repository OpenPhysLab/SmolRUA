"use strict";

(() => {
  const root = document.documentElement;
  const pause = document.querySelector("#animation");
  const reduce = matchMedia("(prefers-reduced-motion:reduce)");

  function label() {
    const zh = root.lang === "zh-CN";
    pause.ariaLabel = root.classList.contains("paused")
      ? zh
        ? "播放动画"
        : "Play scene"
      : zh
        ? "暂停动画"
        : "Pause scene";
  }

  function setPaused(value) {
    root.classList.toggle("paused", value);
    pause.querySelector("use").setAttribute("href", value ? "#play" : "#pause");
    pause.setAttribute("aria-pressed", String(value));
    label();
  }

  new MutationObserver(label).observe(root, { attributes: true, attributeFilter: ["lang"] });
  pause.onclick = () => setPaused(!root.classList.contains("paused"));
  reduce.onchange = () => setPaused(reduce.matches);
  setPaused(reduce.matches);
})();
