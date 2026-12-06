(function () {
  'use strict';

  var STORAGE_KEY = 'grocery-list-items';
  var MAX_LEN = 200;
  // Must be declared before `items = load()` below — a var assigned later is undefined at call time,
  // which makes the cap loop compare against NaN and silently load zero items.
  var MAX_ITEMS = 500;

  var ICON_PENCIL = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>';
  var ICON_TRASH = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>';

  var listEl = document.getElementById('list');
  var statusEl = document.getElementById('status');
  var emptyEl = document.getElementById('empty');
  var addForm = document.getElementById('add-form');
  var addInput = document.getElementById('add-input');

  var items = load();
  var editingId = null;
  var focusEditOnRender = false;
  var refocusCheckId = null;

  function newId() {
    // Fallback for browsers without crypto.randomUUID (Chrome 92+/Firefox 95+/Safari 15.4+)
    return crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now() + '-' + Math.random().toString(36).slice(2);
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      var seen = {};
      var out = [];
      for (var i = 0; i < parsed.length && out.length < MAX_ITEMS; i++) {
        var it = parsed[i];
        if (!it || typeof it.text !== 'string' || typeof it.bought !== 'boolean') continue;
        var id = typeof it.id === 'string' && it.id ? it.id : newId();
        if (seen[id]) continue; // duplicate stored ids break element-id lookups
        seen[id] = true;
        out.push({ id: id, text: it.text.slice(0, MAX_LEN), bought: it.bought });
      }
      return out;
    } catch (e) {
      return [];
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      // Storage unavailable or full; the list still works for this session.
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function findById(id) {
    return items.find(function (it) { return it.id === id; }) || null;
  }

  function rowElement(id) {
    var rows = listEl.querySelectorAll('li');
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].dataset.id === id) return rows[i];
    }
    return null;
  }

  function render() {
    listEl.innerHTML = items.map(function (item) {
      var safeId = escapeHtml(item.id);
      if (item.id === editingId) {
        return (
          '<li class="item" data-id="' + safeId + '">' +
          '<input type="checkbox" class="item-check" disabled aria-label="Bought">' +
          '<form class="edit-form" data-id="' + safeId + '">' +
          '<input type="text" class="edit-input" maxlength="' + MAX_LEN + '" value="' + escapeHtml(item.text) + '" aria-label="Edit item text">' +
          '<button type="submit" class="btn btn-accent">Save</button>' +
          '<button type="button" class="btn btn-cancel" data-action="cancel">Cancel</button>' +
          '</form></li>'
        );
      }
      var checkId = 'check-' + safeId;
      return (
        '<li class="item' + (item.bought ? ' item-bought' : '') + '" data-id="' + safeId + '">' +
        '<input type="checkbox" class="item-check" id="' + checkId + '"' + (item.bought ? ' checked' : '') + '>' +
        '<label class="item-text" for="' + checkId + '">' + escapeHtml(item.text) + '</label>' +
        '<div class="item-actions">' +
        '<button type="button" class="icon-btn icon-edit" data-action="edit" aria-label="Edit ' + escapeHtml(item.text) + '">' + ICON_PENCIL + '</button>' +
        '<button type="button" class="icon-btn icon-delete" data-action="delete" aria-label="Delete ' + escapeHtml(item.text) + '">' + ICON_TRASH + '</button>' +
        '</div></li>'
      );
    }).join('');

    if (items.length === 0) {
      statusEl.hidden = true;
      emptyEl.hidden = false;
    } else {
      var boughtCount = items.filter(function (it) { return it.bought; }).length;
      statusEl.textContent = boughtCount + ' of ' + items.length + ' bought';
      statusEl.hidden = false;
      emptyEl.hidden = true;
    }

    if (refocusCheckId) {
      var check = document.getElementById(refocusCheckId);
      refocusCheckId = null;
      if (check) check.focus();
    }

    if (focusEditOnRender) {
      focusEditOnRender = false;
      var input = listEl.querySelector('.edit-input');
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    }
  }

  function exitEditMode(id) {
    editingId = null;
    render();
    var row = rowElement(id);
    var check = row && row.querySelector('.item-check');
    if (check) check.focus();
  }

  addForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = addInput.value.trim().slice(0, MAX_LEN);
    if (!text) return;
    items.push({ id: newId(), text: text, bought: false });
    addInput.value = '';
    save();
    render();
    addInput.focus();
  });

  listEl.addEventListener('change', function (e) {
    if (!e.target.classList.contains('item-check')) return;
    var item = findById(e.target.closest('li').dataset.id);
    if (!item) return;
    item.bought = e.target.checked;
    refocusCheckId = e.target.id;
    save();
    render();
  });

  listEl.addEventListener('click', function (e) {
    var btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.action === 'cancel') {
      exitEditMode(btn.closest('li').dataset.id);
      return;
    }
    if (!btn.dataset.action) return;
    var id = btn.closest('li').dataset.id;
    if (btn.dataset.action === 'edit') {
      editingId = id;
      focusEditOnRender = true;
      render();
    } else if (btn.dataset.action === 'delete') {
      items = items.filter(function (it) { return it.id !== id; });
      if (editingId === id) editingId = null;
      save();
      render();
    }
  });

  // Enter = save (form submit); empty save = cancel (per spec)
  listEl.addEventListener('submit', function (e) {
    var form = e.target.closest('.edit-form');
    if (!form) return;
    e.preventDefault();
    var id = form.dataset.id;
    var item = findById(id);
    var text = form.querySelector('.edit-input').value.trim().slice(0, MAX_LEN);
    if (item && text) { item.text = text; save(); }
    exitEditMode(id);
  });

  // Escape = cancel; blur is intentionally NOT save (per spec)
  listEl.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!e.target.closest('.edit-input')) return;
    exitEditMode(e.target.closest('li').dataset.id);
  });

  render();
})();
