import assert from "node:assert/strict";
import { mountTarget, targetFromHash, watchHash } from "../apps/cosmic-pr-xy/s3-shell/target-shell.js";

assert.equal(targetFromHash("#https://github.com/"), "https://github.com/");
assert.equal(targetFromHash("#https%3A%2F%2Fgithub.com%2F"), "https://github.com/");
assert.equal(
  targetFromHash("#https://poki.com/games?a=1#featured"),
  "https://poki.com/games?a=1#featured"
);
assert.equal(targetFromHash(""), null);
assert.throws(() => targetFromHash("#javascript:alert(1)"), /Only HTTP and HTTPS/);
assert.throws(() => targetFromHash("#https://user:pass@example.com/"), /embedded credentials/);

const frame = {
  hidden: true,
  onload: null,
  onerror: null,
  src: "",
  title: ""
};
const status = { textContent: "" };
const document = {
  getElementById(id) {
    return id === "target-frame" ? frame : id === "status" ? status : null;
  }
};

assert.equal(mountTarget(document, "#https://github.com/"), "https://github.com/");
assert.equal(frame.src, "https://github.com/");
assert.equal(frame.hidden, false);
assert.equal(frame.title, "Destination website: github.com");
assert.match(status.textContent, /Loading github\.com/);
frame.onload();
assert.match(status.textContent, /Loaded github\.com/);

assert.equal(mountTarget(document, ""), null);
assert.match(status.textContent, /No destination/);
assert.equal(mountTarget(document, "#javascript:alert(1)"), null);
assert.match(status.textContent, /Only HTTP and HTTPS/);

let hashChange;
const shellWindow = {
  location: { hash: "#https://math.example/" },
  addEventListener(type, listener) {
    if (type === "hashchange") hashChange = listener;
  }
};
watchHash(shellWindow, document);
assert.equal(frame.src, "https://math.example/");
shellWindow.location.hash = "#https://github.com/";
hashChange();
assert.equal(frame.src, "https://github.com/");

console.log("Cosmic Pr-xy S3 shell tests passed.");
