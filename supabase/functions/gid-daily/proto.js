// Deno switches the old "__proto__" property off; the Khmer part of fontkit needs it (without it every Khmer word would be left out of the PDF).
// Must be imported BEFORE fontkit.
const probe = {}, parent = { x: 1 };
probe["__proto__"] = parent;
if (Object.getPrototypeOf(probe) !== parent) {
  Object.defineProperty(Object.prototype, "__proto__", { configurable: true, enumerable: false,
    get() { return Object.getPrototypeOf(this); },
    set(p) { if (p === null || typeof p === "object" || typeof p === "function") Object.setPrototypeOf(this, p); } });
}
