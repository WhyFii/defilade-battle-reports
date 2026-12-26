"use strict";
/* Stands in for the desktop program's server: the page asks the same questions, a worker answers. */
const Online = (() => {
  const worker = new Worker("worker.js"), waiting = new Map();
  let last = 0;
  worker.onmessage = ({ data }) => {
    const { yes, no } = waiting.get(data.n);
    waiting.delete(data.n);
    data.error ? no(new Error(data.error)) : yes(data);
  };
  worker.onerror = () => { for (const { no } of waiting.values()) no(new Error("The report reader did not start. Reload the page.")); waiting.clear(); };
  const call = (what, ...args) => new Promise((yes, no) => { waiting.set(++last, { yes, no }); worker.postMessage({ n: last, what, args }); });
  const api = {
    warning: "",
    /** Answers like fetch would. */
    async ask(url, options) {
      const { pathname, searchParams } = new URL(url, "http://x"), [, , what, id, part] = pathname.split("/");
      const got = what === "upload" ? await call("upload", searchParams.get("name"), options.body)
        : what === "battle" ? await call(part || "battle", decodeURIComponent(id)) : await call(what);
      api.warning = got.warning || "";
      return new Response(got.body);
    },
  };
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  return api;
})();
document.documentElement.classList.add("online");
