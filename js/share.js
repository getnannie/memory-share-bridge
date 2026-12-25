// Reads the Web Share Target GET parameters, shows what was received and
// exactly what Continue will send to the Memory App.
// Safety: values are only ever written with textContent (never innerHTML),
// and are not stored or logged. They leave this page only when the user taps
// Continue, which goes to the fixed Memory App address (see bridge.js).
(function () {
  "use strict";

  var FIELDS = ["title", "text", "url"];
  var MAX_DISPLAY_LENGTH = 10000; // keep the "received" display bounded

  function byId(id) {
    return document.getElementById(id);
  }

  function readParam(params, name) {
    var value = params.get(name);
    return typeof value === "string" ? value : "";
  }

  // exact: show the value unchanged and say "not sent" when empty (used for
  // what will be forwarded). Otherwise a placeholder the sharing app sent
  // (for example "Not Provided") is shown as missing, quoting what arrived.
  function show(id, value, exact) {
    var el = byId(id);
    var trimmed = value.trim();
    if (!exact && window.MemoryBridge.isPlaceholder(trimmed)) {
      el.textContent = "Not provided (the app sent \u201C" + trimmed + "\u201D, which is ignored)";
      el.classList.add("missing");
    } else if (trimmed) {
      if (exact) {
        el.textContent = value;
      } else {
        el.textContent = trimmed.length > MAX_DISPLAY_LENGTH
          ? trimmed.slice(0, MAX_DISPLAY_LENGTH) + "… (display shortened)"
          : trimmed;
      }
      el.classList.remove("missing");
    } else {
      el.textContent = exact ? "Nothing \u2014 not sent" : "Not provided";
      el.classList.add("missing");
    }
  }

  function render() {
    var params = new URLSearchParams(window.location.search);
    var received = {};

    FIELDS.forEach(function (name) {
      received[name] = readParam(params, name);
      show("value-" + name, received[name]);
    });

    var prepared = window.MemoryBridge.prepare(received);
    var status = byId("status");

    if (prepared.empty) {
      status.textContent = "No shared content received.";
      byId("empty").hidden = false;
      byId("home-row").hidden = false;
      return;
    }

    status.textContent = "The bridge received shared content. Check it, then tap Continue.";
    byId("received").hidden = false;
    byId("forward").hidden = false;
    show("forward-url", prepared.url, true);
    show("forward-note", prepared.note, true);

    var list = byId("warnings");
    prepared.warnings.forEach(function (message) {
      var item = document.createElement("li");
      item.textContent = message;
      list.appendChild(item);
    });
    list.hidden = prepared.warnings.length === 0;

    // The link only ever points at the fixed destination built by bridge.js.
    byId("continue").href = prepared.destination;
    byId("continue-row").hidden = false;
    byId("continue-note").hidden = false;
  }

  render();
})();
