"use strict";
// The user's own details for sign-up forms (Settings > Saved data): kept encrypted in the secret store, used only when the user picks
// "Saved data" on a sign-up page. Same fields as the Android app.
const store = require("./store");

const FIELDS = ["first", "last", "email", "phone", "username", "street", "number", "postcode", "city", "state", "country", "birthday"];

function get() {
  const o = store.loadSecret("profile", {});
  const out = {};
  if (o && typeof o === "object") for (const k of FIELDS) if (typeof o[k] === "string" && o[k].trim()) out[k] = o[k].trim().slice(0, 120);
  return out;
}

function set(v) {
  const out = {};
  if (v && typeof v === "object") for (const k of FIELDS) if (typeof v[k] === "string" && v[k].trim()) out[k] = v[k].trim().slice(0, 120);
  store.saveSecret("profile", out);
  return out;
}

const usable = () => !!get().email;

/** The saved address and birthday in the shape the page helper's sign-up fill takes (null when nothing was saved). */
function addr(p = get()) {
  const o = {};
  for (const k of ["street", "number", "postcode", "city", "state", "country"]) if (p[k]) o[k] = p[k];
  return Object.keys(o).length ? o : null;
}
function bday(p = get()) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(p.birthday || "");
  return m ? { year: +m[1], month: +m[2], day: +m[3] } : null;
}

module.exports = { FIELDS, get, set, usable, addr, bday };
