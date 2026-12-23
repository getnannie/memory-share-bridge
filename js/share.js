// Reads Web Share Target GET parameters and displays them.
// Safety: values are only ever written with textContent (never innerHTML),
// and are not stored, transmitted or logged.
(function () {
  "use strict";

  var MAX_LENGTH = 10000; // keep display bounded if something huge is shared
  var FIELDS = ["title", "text", "url"];

  function readParam(params, name) {
    var value = params.get(name);
    if (typeof value !== "string") {
      return "";
    }
    value = value.trim();
    if (value.length > MAX_LENGTH) {
      value = value.slice(0, MAX_LENGTH) + "… (truncated)";
    }
    return value;
  }

  function show(id, value) {
    var el = document.getElementById(id);
    if (value) {
      el.textContent = value;
      el.classList.remove("missing");
    } else {
      el.textContent = "Not provided";
      el.classList.add("missing");
    }
  }

  function render() {
    var params = new URLSearchParams(window.location.search);
    var received = 0;

    FIELDS.forEach(function (name) {
      var value = readParam(params, name);
      if (value) {
        received += 1;
      }
      show("value-" + name, value);
    });

    var status = document.getElementById("status");
    if (received > 0) {
      status.textContent = "The bridge received shared content.";
      document.getElementById("received").hidden = false;
    } else {
      status.textContent = "No shared content received.";
      document.getElementById("empty").hidden = false;
    }
  }

  render();
})();
