// Shared defaults and URL validation. Loaded by both the service worker and
// the options page so the two can never disagree about what is valid.

// Bumped whenever the injected scripts change. The service worker pings tabs
// for it after a reload: a tab that cannot answer with the current build is
// running orphaned code and only a page reload can fix it.
var ARC_BUILD = 6

var ARC_DEFAULT_ENGINES = [
  { keyword: 'g', name: 'Google', url: 'https://www.google.com/search?q=%s' },
  { keyword: 'y', name: 'YouTube', url: 'https://www.youtube.com/results?search_query=%s' },
  { keyword: 'gh', name: 'GitHub', url: 'https://github.com/search?q=%s' },
  { keyword: 'w', name: 'Wikipedia', url: 'https://en.wikipedia.org/w/index.php?search=%s' }
]

var ARC_DEFAULT_HOTKEY = { meta: true, ctrl: false, alt: false, shift: false, code: 'KeyK' }

var ARC_DEFAULT_SOURCES = { tabs: true, bookmarks: true, history: true }

var ARC_DEFAULTS = {
  engines: ARC_DEFAULT_ENGINES,
  hotkey: ARC_DEFAULT_HOTKEY,
  sources: ARC_DEFAULT_SOURCES
}

// Only http(s) may ever reach tabs.create. A stored "javascript:" or "data:"
// template would otherwise run with the privileges of whatever page it lands on.
function arcSafeUrl(value) {
  try {
    var u = new URL(String(value))
    return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : null
  } catch (e) {
    return null
  }
}

// Validates a template before it is stored, with the placeholder filled in so
// a template that is only valid when empty cannot slip through.
// A template with no %s gets one appended, so pasting a search URL straight
// out of the address bar is enough.
function arcSafeTemplate(template) {
  var text = String(template).trim()
  if (text.indexOf('%s') === -1) text += '%s'
  var probe = text.replace(/%s/g, 'probe')
  return arcSafeUrl(probe) ? text : null
}

// The list shows keywords as "g:", so people type the colon back. Strip it
// rather than rejecting what the UI just taught them.
function arcNormalizeKeyword(value) {
  return String(value).trim().toLowerCase().replace(/:/g, '')
}

// Returns an error string, or null when the engine is valid.
// `engines` and `skip` let an edit ignore its own row in the duplicate check.
function arcValidateEngine(engine, engines, skip) {
  if (!/^[a-z0-9]{1,4}$/.test(engine.keyword)) return 'Keyword must be 1 to 4 letters or digits.'
  if (!engine.name) return 'Give it a name.'
  for (var i = 0; i < engines.length; i++) {
    if (i !== skip && engines[i].keyword === engine.keyword) return 'That keyword is already in use.'
  }
  if (!arcSafeTemplate(engine.url)) return 'Only http and https addresses are allowed.'
  return null
}

// Anything with a dot and no spaces is probably somewhere the user wants to
// go, not something to search for. Mirrors what the address bar does.
var ARC_IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?(?:[\/?#][\s\S]*)?$/
var ARC_HOSTNAME =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}(?::\d{1,5})?(?:[\/?#][\s\S]*)?$/i

// Returns a safe http(s) URL when the text names a destination, else null.
function arcAsUrl(text) {
  var s = String(text == null ? '' : text).trim()
  if (!s || /\s/.test(s)) return null
  if (/^https?:\/\//i.test(s)) return arcSafeUrl(s)
  // A scheme we will not open must never be rescued by prefixing https://.
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^localhost:\d/i.test(s)) return null
  if (/^localhost(?::\d{1,5})?(?:[\/?#][\s\S]*)?$/i.test(s)) return arcSafeUrl('http://' + s)
  if (ARC_IPV4.test(s)) return arcSafeUrl('http://' + s)
  if (ARC_HOSTNAME.test(s)) return arcSafeUrl('https://' + s)
  return null
}

function arcBuildUrl(template, term) {
  var filled = String(template).replace(/%s/g, encodeURIComponent(term))
  return arcSafeUrl(filled)
}
