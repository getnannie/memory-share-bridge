// Turns Web Share Target values (title, text, url) into the Memory App's
// shared-capture parameters (url, note) and builds the fixed destination link.
// Pure functions only: no DOM, no network, no storage, no logging.
(function (root) {
  "use strict";

  // Fixed destination. Never built from shared content.
  var DESTINATION = "https://memoriesofabhishek.streamlit.app/";

  // Limits agreed with the Memory App (see README, "Memory App contract").
  var MAX_NOTE_LENGTH = 10000; // characters (Unicode code points), as Python counts them
  var MAX_URL_LENGTH = 2048;
  var MAX_DESTINATION_LENGTH = 8000; // whole encoded link, deliberately conservative
  var TRUNCATION_MARKER = "\n\n[… truncated by Share Bridge]";

  // Whole values that mean "missing", sent by some apps instead of leaving a
  // field empty (seen: title "Not Provided" when sharing a Facebook Reel from
  // Chrome). Matched only when they are the entire value, ignoring case and
  // spacing, so real text that merely contains these words is kept.
  var PLACEHOLDERS = ["not provided", "undefined", "null"];

  function clean(value) {
    if (typeof value !== "string") {
      return "";
    }
    // Replace lone surrogates: they cannot be URL-encoded.
    return value.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, function (match, before) {
      return (before || "") + "\uFFFD";
    }).trim();
  }

  function isPlaceholder(value) {
    if (typeof value !== "string") {
      return false;
    }
    var normalised = value.trim().replace(/\s+/g, " ").toLowerCase();
    return PLACEHOLDERS.indexOf(normalised) !== -1;
  }

  // A shared value, or "" if it is missing or only a placeholder.
  function sharedValue(value) {
    var cleaned = clean(value);
    return isPlaceholder(cleaned) ? "" : cleaned;
  }

  function codePoints(value) {
    return Array.from(value);
  }

  // Mirrors the Memory App's validate_url rules, but stricter where that is
  // simpler (ASCII host names only, no IPv6 literals). A URL accepted here is
  // accepted by the Memory App; anything else is kept as note text instead.
  function isValidWebUrl(value) {
    if (typeof value !== "string" || value.length === 0 || value.length > MAX_URL_LENGTH) {
      return false;
    }
    // No whitespace or control characters anywhere.
    if (/[\s\u0000-\u001F\u007F]/.test(value)) {
      return false;
    }
    var match = /^(https?):\/\/([^\/?#]*)/i.exec(value);
    if (!match) {
      return false;
    }
    var authority = match[2];
    if (authority.indexOf("@") !== -1) {
      return false; // user name or password in the link
    }
    var hostPort = /^([^:]*)(?::(\d*))?$/.exec(authority);
    if (!hostPort) {
      return false; // e.g. IPv6 literal or several colons
    }
    if (hostPort[2] && Number(hostPort[2]) > 65535) {
      return false;
    }
    var host = hostPort[1].replace(/\.$/, "");
    if (!host) {
      return false;
    }
    return host.split(".").every(function (label) {
      return label.length > 0 && label.length <= 63 && /^[A-Za-z0-9-]+$/.test(label) &&
        label.charAt(0) !== "-" && label.charAt(label.length - 1) !== "-";
    });
  }

  // A page share: the text is a short lead-in (empty or the page title)
  // followed by exactly one web link at the end. Anything else is ordinary
  // text that merely contains a link, and is left untouched.
  function extractPageLink(text, title) {
    var tokens = text.split(/\s+/);
    var links = tokens.filter(function (token) { return /^https?:\/\//i.test(token); });
    if (links.length !== 1 || tokens[tokens.length - 1] !== links[0] || !isValidWebUrl(links[0])) {
      return null;
    }
    var rest = text.slice(0, text.length - links[0].length).trim();
    if (rest === "" || (title && rest === title)) {
      return { url: links[0], rest: rest };
    }
    return null;
  }

  function encodeQuery(url, note) {
    var parts = [];
    if (url) {
      parts.push("url=" + encodeURIComponent(url));
    }
    if (note) {
      parts.push("note=" + encodeURIComponent(note));
    }
    return parts.length ? DESTINATION + "?" + parts.join("&") : DESTINATION;
  }

  function truncate(note, keep) {
    return codePoints(note).slice(0, keep).join("") + TRUNCATION_MARKER;
  }

  // Keep the note within MAX_NOTE_LENGTH and the whole encoded link within
  // MAX_DESTINATION_LENGTH, shortening only the note (a valid URL is at most
  // 2048 characters, so it always fits). Truncation is always marked.
  function fitNote(url, note) {
    var chars = codePoints(note);
    var tooLong = chars.length > MAX_NOTE_LENGTH;
    if (!tooLong && encodeQuery(url, note).length <= MAX_DESTINATION_LENGTH) {
      return { note: note, tooLong: false, tooLongForLink: false, omitted: false };
    }
    var maxKeep = Math.min(chars.length, MAX_NOTE_LENGTH - codePoints(TRUNCATION_MARKER).length);
    if (encodeQuery(url, truncate(note, 0)).length > MAX_DESTINATION_LENGTH) {
      return { note: "", tooLong: tooLong, tooLongForLink: true, omitted: true };
    }
    var low = 0;
    var high = maxKeep;
    while (low < high) { // largest kept length that still fits
      var mid = Math.ceil((low + high) / 2);
      if (encodeQuery(url, truncate(note, mid)).length <= MAX_DESTINATION_LENGTH) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    return {
      note: truncate(note, low),
      tooLong: tooLong,
      tooLongForLink: low < maxKeep || !tooLong,
      omitted: false
    };
  }

  function prepare(input) {
    var title = sharedValue(input && input.title);
    var text = sharedValue(input && input.text);
    var rawUrl = sharedValue(input && input.url);
    var warnings = [];
    var url = "";
    var invalidUrl = "";

    if (rawUrl) {
      if (isValidWebUrl(rawUrl)) {
        url = rawUrl;
      } else {
        invalidUrl = rawUrl;
        warnings.push("The shared link isn't a valid web address, so it was added to the note instead.");
      }
    }

    if (!url && text) {
      var page = extractPageLink(text, title);
      if (page) {
        url = page.url;
        text = page.rest;
      }
    }

    // Avoid repeating what is already sent elsewhere.
    if (text === url) {
      text = "";
    }
    if (title && (title === url || text.indexOf(title) !== -1)) {
      title = "";
    }

    var note = [title, text, invalidUrl ? "Shared link: " + invalidUrl : ""]
      .filter(Boolean)
      .join("\n\n");

    if (!url && !note) {
      return { empty: true, url: "", note: "", warnings: [], destination: null };
    }

    var fitted = fitNote(url, note);
    if (fitted.omitted) {
      warnings.push("The note couldn't fit in the link to the Memory App, so it was left out.");
    } else {
      if (fitted.tooLong) {
        warnings.push("The note was longer than " + MAX_NOTE_LENGTH +
          " characters, so it was shortened. The end is marked as truncated.");
      }
      if (fitted.tooLongForLink) {
        warnings.push("The note was shortened so the link to the Memory App stays within " +
          MAX_DESTINATION_LENGTH + " characters. The end is marked as truncated.");
      }
    }

    return {
      empty: false,
      url: url,
      note: fitted.note,
      warnings: warnings,
      destination: encodeQuery(url, fitted.note)
    };
  }

  root.MemoryBridge = {
    DESTINATION: DESTINATION,
    MAX_NOTE_LENGTH: MAX_NOTE_LENGTH,
    MAX_DESTINATION_LENGTH: MAX_DESTINATION_LENGTH,
    TRUNCATION_MARKER: TRUNCATION_MARKER,
    isValidWebUrl: isValidWebUrl,
    isPlaceholder: isPlaceholder,
    prepare: prepare
  };
})(typeof window !== "undefined" ? window : this);
