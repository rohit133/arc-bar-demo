// The landing page runs the real bar component against a stubbed chrome API,
// so the demo cannot drift from the shipped UI.

var SAMPLE = [
  { title: 'Inbox (12)', url: 'https://mail.google.com/mail/u/0', type: 'tab', tabId: 1 },
  { title: 'Pull requests', url: 'https://github.com/pulls', type: 'tab', tabId: 2 },
  { title: 'Figma: Arc Bar', url: 'https://figma.com/file/arcbar', type: 'tab', tabId: 3 },
  { title: 'Hacker News', url: 'https://news.ycombinator.com/', type: 'bookmark' },
  { title: 'MDN Web Docs', url: 'https://developer.mozilla.org/', type: 'bookmark' },
  { title: 'Chrome extension docs', url: 'https://developer.chrome.com/docs/extensions', type: 'bookmark' },
  { title: 'Shadow DOM, explained', url: 'https://web.dev/shadowdom-v1/', type: 'history' },
  { title: 'Manifest V3 migration', url: 'https://developer.chrome.com/docs/extensions/migrating', type: 'history' },
  { title: 'CSS backdrop-filter', url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter', type: 'history' }
]

function matches(items, term) {
  var needle = term.toLowerCase()
  return items.filter(function (i) {
    return (i.title + ' ' + i.url).toLowerCase().indexOf(needle) !== -1
  })
}

function fakeSearch(raw, filter) {
  var text = String(raw || '').trim()

  if (filter && filter !== 'all') {
    return matches(SAMPLE.filter(function (i) { return i.type === filter }), text).slice(0, 8)
  }

  if (!text) {
    return SAMPLE.filter(function (i) { return i.type === 'history' }).slice(0, 8)
  }

  var parts = text.match(/^([a-z0-9]{1,4}):\s*([\s\S]*)$/i)
  if (parts) {
    var engine = ARC_DEFAULT_ENGINES.find(function (e) { return e.keyword === parts[1].toLowerCase() })
    if (engine) {
      return [{
        title: parts[2] ? engine.name + ': ' + parts[2] : 'Search ' + engine.name,
        url: arcBuildUrl(engine.url, parts[2]),
        type: 'search'
      }]
    }
  }

  var web = {
    title: 'Google: ' + text,
    url: arcBuildUrl(ARC_DEFAULT_ENGINES[0].url, text),
    type: 'search'
  }
  var local = matches(SAMPLE, text).slice(0, 6)

  var destination = arcAsUrl(text)
  if (destination) {
    return [{ title: destination, url: destination, type: 'go' }].concat(local, [web])
  }
  return [web].concat(local)
}

window.chrome = {
  runtime: {
    lastError: null,
    sendMessage: function (msg, cb) {
      if (msg.type === 'search' && cb) cb(fakeSearch(msg.query, msg.filter))
      if (msg.type === 'open') window.open(msg.item.url, '_blank', 'noopener')
    },
    onMessage: { addListener: function () {}, removeListener: function () {} }
  },
  storage: {
    sync: { get: function (d, cb) { cb(d) } },
    onChanged: { addListener: function () {}, removeListener: function () {} }
  }
}

var style = document.createElement('style')
style.textContent = BAR_CSS
document.head.appendChild(style)

var bar = createArcBar(document.getElementById('bar'), {
  onClose: function () { bar.focus() }
})

// Open with the hotkey from anywhere on the page, as the extension would.
window.addEventListener('keydown', function (e) {
  if ((e.metaKey || e.ctrlKey) && e.code === 'KeyK') {
    e.preventDefault()
    bar.focus()
  }
})

// Scroll reveal. IntersectionObserver, not a scroll listener: no reflow per frame.
var seen = new IntersectionObserver(function (entries) {
  entries.forEach(function (e) {
    if (!e.isIntersecting) return
    e.target.classList.add('seen')
    seen.unobserve(e.target)
  })
}, { rootMargin: '0px 0px -12% 0px' })

document.querySelectorAll('.reveal').forEach(function (el) { seen.observe(el) })
