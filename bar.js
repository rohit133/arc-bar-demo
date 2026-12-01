// Shared command-bar renderer. Used by the in-page overlay, the new tab page
// and the settings walkthrough so every surface stays one implementation.

var ARC_ICONS = {
  tab: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18"/>',
  bookmark: '<path d="M6 3h12a1 1 0 0 1 1 1v16l-7-4.6L5 20V4a1 1 0 0 1 1-1z"/>',
  history: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.4 2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/>',
  go: '<path d="M5 12h13"/><path d="M13 6l6 6-6 6"/>',
  action: '<path d="M4 7h9M19 7h1M4 17h5M15 17h5"/><circle cx="16" cy="7" r="2.4"/><circle cx="12" cy="17" r="2.4"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>'
}

var ARC_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'tab', label: 'Tabs' },
  { id: 'bookmark', label: 'Bookmarks' },
  { id: 'history', label: 'History' }
]

var ARC_GROUPS = {
  go: 'Open',
  search: 'Search',
  tab: 'Open tabs',
  bookmark: 'Bookmarks',
  history: 'Recents',
  action: 'Actions'
}

function arcIcon(name, size) {
  var body = ARC_ICONS[name] || ARC_ICONS.search
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" ' +
    'stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' + body + '</svg>'
}

function arcEscape(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function arcShortUrl(url) {
  if (!url) return ''
  try {
    var u = new URL(url)
    var s = u.host.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname)
    return s.length > 52 ? s.slice(0, 51) + '…' : s
  } catch (e) {
    return String(url).slice(0, 52)
  }
}

/**
 * Renders the bar into `host` and returns a small controller.
 * `opts.embedded` drops the panel chrome for an inline host.
 * `opts.onClose` runs when the user dismisses it.
 */
function createArcBar(host, opts) {
  opts = opts || {}

  // Lets a demo drive the real component against scripted data instead of the
  // worker, so documentation can never drift from the shipped UI.
  function send(msg, cb) {
    if (opts.transport) return opts.transport(msg, cb)
    return chrome.runtime.sendMessage(msg, cb)
  }
  var rows = []
  var cursor = -1
  var filter = 'all'
  var timer = null
  var typed = ''
  var growing = true

  host.innerHTML =
    '<div class="arc' + (opts.embedded ? ' embedded' : '') + '" role="dialog" aria-label="Command bar">' +
      '<div class="field">' +
        '<input class="input" type="text" spellcheck="false" autocomplete="off" ' +
        'autocorrect="off" autocapitalize="off" aria-label="Search" placeholder="Search" />' +
        '<button type="button" class="dismiss" aria-label="Close">' + arcIcon('close', 16) + '</button>' +
      '</div>' +
      '<div class="tabs" role="tablist">' +
        ARC_FILTERS.map(function (f, i) {
          return '<button type="button" class="tab' + (f.id === 'all' ? ' on' : '') + '" ' +
            'role="tab" data-filter="' + f.id + '">' + f.label +
            '<kbd class="tabkey">' + (i + 1) + '</kbd></button>'
        }).join('') +
      '</div>' +
      '<div class="list" role="listbox"></div>' +
      '<div class="legend">' +
        '<span class="hint"><kbd>↑</kbd><kbd>↓</kbd><span class="lab">Move</span></span>' +
        '<span class="hint"><kbd>↵</kbd><span class="lab">Open</span></span>' +
        '<span class="hint"><kbd>⌘</kbd><kbd>1</kbd><span class="lab">to</span>' +
          '<kbd>4</kbd><span class="lab">Section</span></span>' +
        '<span class="gap"></span>' +
        '<button type="button" class="settings">' +
          '<span class="lab">Settings</span><kbd>⌘</kbd><kbd>,</kbd></button>' +
        '<span class="hint"><kbd>esc</kbd><span class="lab">Close</span></span>' +
      '</div>' +
    '</div>'

  var input = host.querySelector('.input')
  var list = host.querySelector('.list')

  host.querySelector('.settings').addEventListener('click', function () {
    send({ type: 'options' })
  })

  host.querySelector('.dismiss').addEventListener('click', close)

  Array.prototype.forEach.call(host.querySelectorAll('.tab'), function (el) {
    el.addEventListener('click', function () { setFilter(el.dataset.filter) })
  })

  // Keystrokes must not reach the host page. Without this a page script could
  // observe everything typed here, which includes bookmark and history terms.
  ;['keydown', 'keyup', 'keypress', 'input'].forEach(function (evt) {
    input.addEventListener(evt, function (e) { e.stopPropagation() })
  })

  input.addEventListener('keydown', function (e) {
    var mod = e.metaKey || e.ctrlKey

    if (mod && e.key === ',') { e.preventDefault(); send({ type: 'options' }); return }
    if (mod && e.key >= '1' && e.key <= String(ARC_FILTERS.length)) {
      e.preventDefault()
      var pick = ARC_FILTERS[Number(e.key) - 1]
      var tab = host.querySelector('.tab[data-filter="' + pick.id + '"]')
      if (tab && !tab.hidden) setFilter(pick.id)
      return
    }

    if (e.key === 'Escape') { e.preventDefault(); close() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); move(1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1) }
    else if (e.key === 'ArrowRight' && hasCompletion()) {
      // Right accepts the inline completion, as the address bar does. Only
      // once it is accepted does Right go back to changing section.
      e.preventDefault()
      acceptCompletion()
    }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stepFilter(-1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepFilter(1) }
    else if (e.key === 'Enter') { e.preventDefault(); run(rows[cursor]) }
  })

  input.addEventListener('input', function () {
    clearTimeout(timer)
    var value = input.value
    // Completing while the user is deleting would fight them for the caret.
    growing = value.length > typed.length
    typed = value
    timer = setTimeout(function () { query(value) }, 140)
  })

  query('')
  hideDisabledSections()

  // A section the user switched off should not be offered at all.
  function hideDisabledSections() {
    send({ type: 'sources' }, function (sources) {
      if ((!opts.transport && chrome.runtime.lastError) || !sources) return
      Array.prototype.forEach.call(host.querySelectorAll('.tab'), function (el) {
        var key = el.dataset.filter
        var off = (key === 'tab' && !sources.tabs) ||
          (key === 'bookmark' && !sources.bookmarks) ||
          (key === 'history' && !sources.history)
        el.hidden = off
      })
    })
  }

  function setFilter(next) {
    filter = next
    Array.prototype.forEach.call(host.querySelectorAll('.tab'), function (el) {
      el.classList.toggle('on', el.dataset.filter === next)
    })
    query(input.value)
  }

  function stepFilter(step) {
    var at = ARC_FILTERS.findIndex(function (f) { return f.id === filter })
    for (var n = 1; n <= ARC_FILTERS.length; n++) {
      var next = ARC_FILTERS[(at + step * n + ARC_FILTERS.length * n) % ARC_FILTERS.length]
      var el = host.querySelector('.tab[data-filter="' + next.id + '"]')
      if (el && !el.hidden) return setFilter(next.id)
    }
  }

  function hasCompletion() {
    return input.selectionStart !== input.selectionEnd
  }

  function acceptCompletion() {
    input.setSelectionRange(input.value.length, input.value.length)
    typed = input.value
  }

  // The host a result lives on, which is what the address bar completes to.
  function hostOf(url) {
    try {
      return new URL(url).host.replace(/^www\./, '')
    } catch (e) {
      return null
    }
  }

  /**
   * Completes the typed text inline from the user's own history, bookmarks and
   * tabs, leaving the added part selected so the next keystroke replaces it.
   * Returns the row it completed to, or -1.
   */
  function complete() {
    if (!growing || !typed || /[\s:]/.test(typed)) return -1
    // A newer keystroke landed while the search was in flight.
    if (input.value !== typed) return -1

    var needle = typed.toLowerCase()
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].type === 'search') continue
      var host = hostOf(rows[i].url)
      if (!host) continue
      if (host.toLowerCase().indexOf(needle) === 0 && host.length > typed.length) {
        input.value = typed + host.slice(typed.length)
        input.setSelectionRange(typed.length, host.length)
        return i
      }
    }
    return -1
  }

  function query(text) {
    send({ type: 'search', query: text, filter: filter }, function (res) {
      // Silence here is ambiguous: it can mean no matches, a restarting service
      // worker, or this script being orphaned by an extension reload. The last
      // case is unrecoverable from inside the page, so name it precisely.
      var err = opts.transport ? null : chrome.runtime.lastError
      if (err || !res) {
        var why = (err && err.message) || ''
        rows = []
        cursor = -1
        list.innerHTML = '<div class="empty">' + (/context invalidated|Receiving end/i.test(why)
          ? 'Arc Bar was updated. Reload this page to finish.'
          : 'Background service is not responding. Reload the extension.') + '</div>'
        return
      }
      rows = res
      cursor = rows.length ? 0 : -1
      // Selecting the completed row keeps Enter honest: it opens what the
      // input now reads, not what was typed before completion.
      var completed = complete()
      if (completed >= 0) cursor = completed
      paint()
    })
  }

  function paint() {
    if (!rows.length) {
      list.innerHTML = '<div class="empty">No matches</div>'
      return
    }

    var html = ''
    var section = null
    rows.forEach(function (r, i) {
      if (r.type !== section) {
        section = r.type
        html += '<div class="group">' + arcEscape(ARC_GROUPS[r.type] || 'Results') + '</div>'
      }
      html += '<div class="row' + (i === cursor ? ' on' : '') + '" style="--i:' + i + '" ' +
        'data-i="' + i + '" role="option" aria-selected="' + (i === cursor) + '">' +
        arcIcon(r.type, 19) +
        '<div class="text"><span class="title">' + arcEscape(r.title) + '</span>' +
        '<span class="sub">' + arcEscape(arcShortUrl(r.url)) + '</span></div>' +
        '<span class="go">↵</span></div>'
    })
    list.innerHTML = html

    Array.prototype.forEach.call(list.querySelectorAll('.row'), function (el) {
      el.addEventListener('click', function () { run(rows[Number(el.dataset.i)]) })
    })
  }

  function move(step) {
    if (!rows.length) return
    cursor = (cursor + step + rows.length) % rows.length
    Array.prototype.forEach.call(list.querySelectorAll('.row'), function (el) {
      var isOn = Number(el.dataset.i) === cursor
      el.classList.toggle('on', isOn)
      el.setAttribute('aria-selected', String(isOn))
      if (isOn) el.scrollIntoView({ block: 'nearest' })
    })
  }

  function run(item) {
    if (!item) return
    close()
    send({ type: 'open', item: item })
  }

  function reset() {
    rows = []
    cursor = -1
    list.innerHTML = ''
    input.value = ''
    typed = ''
    growing = true
    setFilter('all')
  }

  function focus() {
    requestAnimationFrame(function () { input.focus() })
  }

  function close() {
    reset()
    if (opts.onClose) opts.onClose()
  }

  return { reset: reset, focus: focus, close: close }
}
