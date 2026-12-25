// Lightweight tests for js/bridge.js and js/share.js. No dependencies.
// Run from the repository root with JavaScriptCore (built into macOS):
//   /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc tests/run_tests.js
// These are not browser tests: share.js runs against a minimal fake DOM.

var results = { passed: 0, failed: 0 };

function test(name, fn) {
  try {
    fn();
    results.passed += 1;
    print("ok   - " + name);
  } catch (error) {
    results.failed += 1;
    print("FAIL - " + name + "\n       " + error.message);
  }
}

function assertEqual(actual, expected, label) {
  var a = JSON.stringify(actual);
  var e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error((label ? label + ": " : "") + "expected " + e + ", got " + a);
  }
}

function assert(condition, label) {
  if (!condition) {
    throw new Error(label || "assertion failed");
  }
}

// Decode a query string the way Python's parse_qs does (+ is a space).
// Returns { key: [values...] } so repeated keys would be visible.
function parseQuery(link) {
  var out = {};
  var query = link.split("?")[1] || "";
  query.split("&").filter(Boolean).forEach(function (pair) {
    var index = pair.indexOf("=");
    var key = decodeURIComponent(pair.slice(0, index).replace(/\+/g, " "));
    var value = decodeURIComponent(pair.slice(index + 1).replace(/\+/g, " "));
    (out[key] = out[key] || []).push(value);
  });
  return out;
}

function codePointLength(value) {
  return Array.from(value).length;
}

load("js/bridge.js");
var B = this.MemoryBridge;
var DEST = "https://memoriesofabhishek.streamlit.app/";

// --- bridge.js ---------------------------------------------------------------

test("destination is fixed", function () {
  assertEqual(B.DESTINATION, DEST);
});

test("URL supplied separately is forwarded as url", function () {
  var r = B.prepare({ title: "Example page", text: "", url: "https://example.com/a?b=1" });
  assertEqual(r.url, "https://example.com/a?b=1");
  assertEqual(r.note, "Example page");
  assertEqual(r.warnings, []);
  assertEqual(parseQuery(r.destination), { url: ["https://example.com/a?b=1"], note: ["Example page"] });
});

test("URL supplied as standalone text is recognised", function () {
  var r = B.prepare({ title: "Example page", text: "  https://example.com/article  ", url: "" });
  assertEqual(r.url, "https://example.com/article");
  assertEqual(r.note, "Example page");
});

test("page share: title followed by the link in text", function () {
  var r = B.prepare({ title: "Great article", text: "Great article\nhttps://example.com/x", url: "" });
  assertEqual(r.url, "https://example.com/x");
  assertEqual(r.note, "Great article");
});

test("ordinary text that contains a URL is not split", function () {
  var text = "Read https://example.com/x before Friday, it explains the plan";
  var r = B.prepare({ title: "", text: text, url: "" });
  assertEqual(r.url, "");
  assertEqual(r.note, text);
  assertEqual(parseQuery(r.destination), { note: [text] });
});

test("text ending with a link after other words is kept whole", function () {
  var text = "My thoughts on this: worth a look https://example.com/x";
  var r = B.prepare({ title: "", text: text, url: "" });
  assertEqual(r.url, "");
  assertEqual(r.note, text);
});

test("title + text are combined without duplicating the title", function () {
  var r1 = B.prepare({ title: "Trip ideas", text: "Visit the lake in spring", url: "" });
  assertEqual(r1.note, "Trip ideas\n\nVisit the lake in spring");
  var r2 = B.prepare({ title: "Trip ideas", text: "Trip ideas: visit the lake", url: "" });
  assertEqual(r2.note, "Trip ideas: visit the lake");
});

test("text without a title is kept as the note", function () {
  var r = B.prepare({ title: "", text: "Just a thought", url: "" });
  assertEqual(r.note, "Just a thought");
  assertEqual(parseQuery(r.destination), { note: ["Just a thought"] });
});

test("title equal to the URL is not repeated in the note", function () {
  var r = B.prepare({ title: "https://example.com/", text: "", url: "https://example.com/" });
  assertEqual(r.note, "");
  assertEqual(parseQuery(r.destination), { url: ["https://example.com/"] });
});

test("invalid URLs are kept as note text, never sent as url", function () {
  var bad = [
    "javascript:alert(1)",
    "ftp://example.com/file",
    "https://user:pass@example.com/",
    "https://exa mple.com/",
    "https://-bad-.com/",
    "https://example.com:99999/",
    "https:///nohost",
    "https://" + "a".repeat(2050) + ".com/"
  ];
  bad.forEach(function (value) {
    var r = B.prepare({ title: "", text: "", url: value });
    assertEqual(r.url, "", value);
    assertEqual(r.note, "Shared link: " + value, "kept in note");
    assert(r.warnings.length === 1, "warned: " + value);
    assert(!("url" in parseQuery(r.destination)), "no url param: " + value);
  });
});

test("an invalid standalone link in text stays in the note", function () {
  var r = B.prepare({ title: "", text: "javascript:alert(1)", url: "" });
  assertEqual(r.url, "");
  assertEqual(r.note, "javascript:alert(1)");
});

test("valid URL forms are accepted", function () {
  ["http://example.com", "HTTPS://Example.COM/path", "https://sub.example.co.uk:8443/a#b",
    "https://example.com./x", "https://xn--bcher-kva.example/"].forEach(function (value) {
    assert(B.isValidWebUrl(value), value);
  });
});

test("empty share sends nothing", function () {
  [{}, { title: "", text: "", url: "" }, { title: "  ", text: "\n\t", url: " " }].forEach(function (input) {
    var r = B.prepare(input);
    assertEqual(r.empty, true);
    assertEqual(r.destination, null);
  });
});

test("empty parameters are never sent", function () {
  var r1 = B.prepare({ title: "", text: "", url: "https://example.com/" });
  assertEqual(Object.keys(parseQuery(r1.destination)), ["url"]);
  var r2 = B.prepare({ title: "", text: "Hello", url: "" });
  assertEqual(Object.keys(parseQuery(r2.destination)), ["note"]);
});

test("only url and note are ever sent (no sid, title or user)", function () {
  var r = B.prepare({ title: "T", text: "x", url: "https://example.com/", sid: "abc", user: "Someone" });
  Object.keys(parseQuery(r.destination)).forEach(function (key) {
    assert(key === "url" || key === "note", "unexpected param " + key);
  });
});

test("note over 10,000 characters is truncated with a visible marker", function () {
  // ASCII letters encode 1:1, but 10,000 of them exceed the 8,000 link limit,
  // so test the note limit with a link-friendly length check too.
  var long = "a".repeat(12000);
  var r = B.prepare({ title: "", text: long, url: "" });
  assert(codePointLength(r.note) <= B.MAX_NOTE_LENGTH, "note within limit");
  assert(r.note.slice(-B.TRUNCATION_MARKER.length) === B.TRUNCATION_MARKER, "marker present");
  assert(r.warnings.some(function (w) { return w.indexOf("longer than 10000") !== -1; }), "note-limit warning");
  assert(r.destination.length <= B.MAX_DESTINATION_LENGTH, "link within limit");
});

test("destination link stays within 8,000 characters, shortening the note only", function () {
  var url = "https://example.com/" + "p".repeat(1500);
  var note = "ü€😀 ".repeat(3000); // multi-byte characters expand a lot when encoded
  var r = B.prepare({ title: "", text: note, url: url });
  assert(r.destination.length <= B.MAX_DESTINATION_LENGTH, "length " + r.destination.length);
  assertEqual(r.url, url, "url untouched");
  var q = parseQuery(r.destination);
  assertEqual(q.url, [url]);
  assert(q.note[0].slice(-B.TRUNCATION_MARKER.length) === B.TRUNCATION_MARKER, "marker present");
  assert(r.warnings.some(function (w) { return w.indexOf("8000") !== -1; }), "link-limit warning");
  assert(note.indexOf(q.note[0].slice(0, -B.TRUNCATION_MARKER.length)) === 0, "note is a prefix of the original");
});

test("short content is never truncated or warned about", function () {
  var r = B.prepare({ title: "A", text: "B", url: "https://example.com/" });
  assertEqual(r.warnings, []);
  assert(r.note.indexOf(B.TRUNCATION_MARKER) === -1);
});

test("worst-case valid URL still leaves room and is not shortened", function () {
  var url = "https://example.com/" + "%".repeat(2028); // 2048 chars, each % encodes to %25
  assert(B.isValidWebUrl(url));
  var r = B.prepare({ title: "", text: "note", url: url });
  assertEqual(r.url, url);
  assert(r.destination.length <= B.MAX_DESTINATION_LENGTH, "length " + r.destination.length);
});

test("lone surrogates do not break encoding", function () {
  var r = B.prepare({ title: "", text: "bad \uD800 char", url: "" });
  assertEqual(parseQuery(r.destination).note, ["bad \uFFFD char"]);
});

// --- Missing-field placeholders (regression: Facebook Reel shared from Chrome) --

var REEL = "https://www.facebook.com/reel/1234567890123456?mibextid=abc";

test("Facebook Reel: title 'Not Provided' + Reel URL in text sends only the link", function () {
  var r = B.prepare({ title: "Not Provided", text: REEL, url: "" });
  assertEqual(r.url, REEL);
  assertEqual(r.note, "");
  assertEqual(r.warnings, []);
  assertEqual(parseQuery(r.destination), { url: [REEL] });
});

test("Facebook Reel: missing title + Reel URL in text sends only the link", function () {
  assertEqual(parseQuery(B.prepare({ text: REEL }).destination), { url: [REEL] });
  assertEqual(parseQuery(B.prepare({ title: "", text: REEL, url: "" }).destination), { url: [REEL] });
});

test("placeholder in url is absent: not forwarded, not added to the note, no warning", function () {
  var r = B.prepare({ title: "", text: REEL, url: "Not Provided" });
  assertEqual(r.url, REEL);
  assertEqual(r.note, "");
  assertEqual(r.warnings, []);
});

test("placeholder variants are recognised only as whole values", function () {
  ["Not Provided", "not provided", "  NOT   PROVIDED \n", "undefined", "null", "Null"].forEach(function (value) {
    assert(B.isPlaceholder(value), value);
    var r = B.prepare({ title: value, text: value, url: value });
    assertEqual(r.empty, true, value);
  });
});

test("real text containing the same words is kept", function () {
  ["The reason was not provided by the company", "Not provided yet", "null pointer bug",
    "Why is this undefined?", "Not Provided: a short film"].forEach(function (value) {
    assert(!B.isPlaceholder(value), value);
    assertEqual(B.prepare({ title: "", text: value, url: "" }).note, value, value);
  });
  var r = B.prepare({ title: "Not provided yet", text: REEL, url: "" });
  assertEqual(r.note, "Not provided yet");
});

test("every combination of missing title/text/url forwards only real values", function () {
  var real = { title: "My title", text: "Some text", url: "https://example.com/p" };
  var missing = [undefined, "", "   ", "Not Provided"];
  var forms = function (name) { return [real[name]].concat(missing); };
  var count = 0;
  forms("title").forEach(function (title) {
    forms("text").forEach(function (text) {
      forms("url").forEach(function (url) {
        count += 1;
        var input = {};
        if (title !== undefined) { input.title = title; }
        if (text !== undefined) { input.text = text; }
        if (url !== undefined) { input.url = url; }
        var label = JSON.stringify(input);
        var r = B.prepare(input);
        var expectedNote = [title === real.title ? title : "", text === real.text ? text : ""]
          .filter(Boolean).join("\n\n");
        var expectedUrl = url === real.url ? url : "";
        if (!expectedNote && !expectedUrl) {
          assertEqual(r.empty, true, label);
          return;
        }
        var expected = {};
        if (expectedUrl) { expected.url = [expectedUrl]; }
        if (expectedNote) { expected.note = [expectedNote]; }
        assertEqual(parseQuery(r.destination), expected, label);
        assertEqual(r.warnings, [], label);
        assert(r.destination.toLowerCase().indexOf("provided") === -1, "placeholder leaked: " + label);
      });
    });
  });
  assertEqual(count, 125);
});

// --- share.js against a minimal fake DOM -------------------------------------

function fakeElement(id) {
  var el = {
    id: id, hidden: true, href: "", children: [], innerHTMLWrites: 0, _text: "",
    classList: { add: function () {}, remove: function () {} },
    appendChild: function (child) { this.children.push(child); }
  };
  Object.defineProperty(el, "textContent", {
    get: function () { return this._text; },
    set: function (v) { this._text = String(v); }
  });
  Object.defineProperty(el, "innerHTML", {
    get: function () { return ""; },
    set: function () { this.innerHTMLWrites += 1; }
  });
  return el;
}

function runSharePage(search) {
  var elements = {};
  var self = this;
  self.document = {
    getElementById: function (id) { return elements[id] || (elements[id] = fakeElement(id)); },
    createElement: function () { return fakeElement("li"); }
  };
  self.window = { location: { search: search }, MemoryBridge: B };
  self.URLSearchParams = function (query) {
    var parsed = parseQuery("?" + query.replace(/^\?/, ""));
    this.get = function (name) { return parsed[name] ? parsed[name][parsed[name].length - 1] : null; };
  };
  load("js/share.js");
  return elements;
}

test("share page: malicious HTML is only ever written as text", function () {
  var payload = "<script>alert(1)</script><img src=x onerror=alert(2)>";
  var els = runSharePage("?title=" + encodeURIComponent(payload) + "&text=" + encodeURIComponent(payload));
  assertEqual(els["value-title"].textContent, payload);
  assertEqual(els["forward-note"].textContent, payload, "title equals text, so the note is the text once");
  Object.keys(els).forEach(function (id) {
    assertEqual(els[id].innerHTMLWrites, 0, "innerHTML written on " + id);
  });
});

test("share page: Continue goes only to the fixed destination with expected params", function () {
  var els = runSharePage("?title=Example&text=" + encodeURIComponent("https://example.com/a b") + "&url=" +
    encodeURIComponent("https://example.com/page"));
  var href = els["continue"].href;
  assert(href.indexOf(DEST + "?") === 0, "starts with destination: " + href);
  assertEqual(parseQuery(href), { url: ["https://example.com/page"], note: ["Example\n\nhttps://example.com/a b"] });
  assertEqual(els["continue-row"].hidden, false);
});

test("share page: Continue cannot be redirected by shared content", function () {
  var els = runSharePage("?url=" + encodeURIComponent("https://evil.example/") + "&text=" +
    encodeURIComponent("//evil.example"));
  assert(els["continue"].href.indexOf(DEST + "?") === 0, els["continue"].href);
});

test("share page: empty share shows the message and no Continue", function () {
  runSharePage("");
  // Elements share.js never touched keep their initial state (hidden, no href).
  var get = this.document.getElementById;
  assertEqual(get("empty").hidden, false);
  assertEqual(get("home-row").hidden, false);
  assertEqual(get("continue-row").hidden, true);
  assertEqual(get("continue").href, "");
});

test("share page: warnings are shown when the note is truncated", function () {
  var els = runSharePage("?text=" + encodeURIComponent("x".repeat(12000)));
  assertEqual(els["warnings"].hidden, false);
  assert(els["warnings"].children.length >= 1);
});

test("share page: Facebook Reel share shows the placeholder as ignored and sends no note", function () {
  var els = runSharePage("?title=Not%20Provided&text=" + encodeURIComponent(REEL));
  assertEqual(els["value-title"].textContent, "Not provided (the app sent \u201CNot Provided\u201D, which is ignored)");
  assertEqual(els["value-url"].textContent, "Not provided");
  assertEqual(els["forward-url"].textContent, REEL);
  assertEqual(els["forward-note"].textContent, "Nothing \u2014 not sent");
  assertEqual(parseQuery(els["continue"].href), { url: [REEL] });
  assertEqual(els["warnings"].hidden, true);
});

test("share page: empty forwarded fields say they are not sent", function () {
  var els = runSharePage("?text=" + encodeURIComponent("Only a note"));
  assertEqual(els["forward-url"].textContent, "Nothing \u2014 not sent");
  assertEqual(els["forward-note"].textContent, "Only a note");
});

test("share page: only placeholders is an empty share", function () {
  runSharePage("?title=Not%20Provided&text=undefined&url=null");
  var get = this.document.getElementById;
  assertEqual(get("empty").hidden, false);
  assertEqual(get("continue-row").hidden, true);
});

print("\n" + results.passed + " passed, " + results.failed + " failed");
if (results.failed > 0) {
  throw new Error("tests failed");
}
