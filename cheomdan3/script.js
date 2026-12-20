(function () {
  'use strict';

  /* =====================================================================
     [설정] 통합 방문예약 알림 연동 — modelhousepage-reserve (Google Apps Script)
     신청 버튼을 누르면 별도 절차 없이 예약 내용이 자동 전송되고,
     신청자에게는 완료 안내 창이 표시됩니다.
     ===================================================================== */
  var NOTIFICATION_ENDPOINT = 'https://script.google.com/macros/s/AKfycbxn6sExIxumpD46X3XTS8aab5Oql5xgPdXUPScGe9YnPoy6kilWViurx5FU5TRYsi5A7w/exec';
  var SALES_PHONE           = '1800-6589';
  var SITE_PREFIX           = '[첨단3지구 동시관람] ';
  var AGENCY_SUBJECT        = '[첨단3지구 동시관람] 방문예약 신청';

  /* ---------------- 헤더 ---------------- */
  var header = document.getElementById('hd');
  function onScroll() {
    if (!header) return;
    if (window.scrollY > 8) header.classList.add('is-scrolled');
    else header.classList.remove('is-scrolled');
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------------- 모달 공통 (뒤로가기 시 창만 닫힘) ---------------- */
  var openModalEl = null;
  var lastFocused = null;
  var modalHistoryPushed = false;

  function openModal(el) {
    if (!el) return;
    lastFocused = document.activeElement;
    el.hidden = false;
    openModalEl = el;
    document.body.classList.add('modal-open');
    if (window.history && window.history.pushState) {
      try {
        window.history.pushState({ modal: el.id }, '', window.location.href);
        modalHistoryPushed = true;
      } catch (err) {
        modalHistoryPushed = false;
      }
    }
    var first = el.querySelector('button, a[href]');
    if (first) first.focus();
  }
  function closeModal(el, fromPopstate) {
    if (!el || el.hidden) return;
    el.hidden = true;
    openModalEl = null;
    document.body.classList.remove('modal-open');
    if (!fromPopstate && modalHistoryPushed && window.history && window.history.state && window.history.state.modal === el.id) {
      modalHistoryPushed = false;
      window.history.back();
    } else {
      modalHistoryPushed = false;
    }
    if (fromPopstate && lightboxState) lightboxState = null;
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  window.addEventListener('popstate', function () {
    if (openModalEl && !openModalEl.hidden) {
      modalHistoryPushed = false;
      closeModal(openModalEl, true);
    }
  });

  /* ---------------- 단지 전환 탭 ---------------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('[role="tabpanel"]'));

  function activateTab(tab) {
    if (!tab) return;
    tabs.forEach(function (t) {
      var on = t === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
    });
    panels.forEach(function (p) {
      var on = p.id === tab.getAttribute('aria-controls');
      p.hidden = !on;
      if (on) revealInside(p);
    });
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () { activateTab(tab); });
    tab.addEventListener('keydown', function (e) {
      var next = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = tabs[(i + 1) % tabs.length];
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        activateTab(next);
        next.focus();
      }
    });
  });

  /* ---------------- 이미지 확대 라이트박스 ---------------- */
  var lightbox = document.getElementById('lightbox');
  var lbImg = document.getElementById('lbImg');
  var lbCap = document.getElementById('lbCap');
  var lbClose = document.getElementById('lbClose');
  var lbPrev = document.getElementById('lbPrev');
  var lbNext = document.getElementById('lbNext');
  var lightboxState = null;

  function itemsInGroup(group) {
    return Array.prototype.slice.call(document.querySelectorAll('[data-lb-group="' + group + '"]'));
  }

  function renderLightbox() {
    if (!lightboxState) return;
    var items = lightboxState.items;
    var item = items[lightboxState.index];
    if (!item) return;
    lbImg.src = item.getAttribute('data-lb-src');
    lbImg.alt = item.getAttribute('data-lb-cap') || '';
    lbCap.textContent = item.getAttribute('data-lb-cap') || '';
    var multi = items.length > 1;
    lbPrev.hidden = !multi;
    lbNext.hidden = !multi;
  }

  function openLightbox(trigger) {
    var group = trigger.getAttribute('data-lb-group') || ('single-' + trigger.getAttribute('data-lb-src'));
    var items = itemsInGroup(group);
    if (!items.length) items = [trigger];
    var idx = items.indexOf(trigger);
    if (idx < 0) idx = 0;
    lightboxState = { items: items, index: idx };
    renderLightbox();
    openModal(lightbox);
  }

  function stepLightbox(dir) {
    if (!lightboxState) return;
    var n = lightboxState.items.length;
    if (n < 2) return;
    lightboxState.index = (lightboxState.index + dir + n) % n;
    renderLightbox();
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-lb-src]'), function (el) {
    el.addEventListener('click', function () { openLightbox(el); });
  });
  if (lbClose) lbClose.addEventListener('click', function () { closeModal(lightbox); });
  if (lbPrev) lbPrev.addEventListener('click', function () { stepLightbox(-1); });
  if (lbNext) lbNext.addEventListener('click', function () { stepLightbox(1); });
  if (lightbox) {
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox || e.target === lightbox.querySelector('.lb-card')) closeModal(lightbox);
    });
  }

  /* ---------------- 입력 필드 / 연락처 자동 포맷 ---------------- */
  function formatPhone(raw) {
    var d = String(raw).replace(/[^0-9]/g, '').slice(0, 11);
    if (!d) return '';
    if (d.indexOf('02') === 0) {
      if (d.length <= 2) return d;
      if (d.length <= 5) return d.slice(0, 2) + '-' + d.slice(2);
      if (d.length <= 9) return d.slice(0, 2) + '-' + d.slice(2, 5) + '-' + d.slice(5);
      return d.slice(0, 2) + '-' + d.slice(2, 6) + '-' + d.slice(6, 10);
    }
    if (d.indexOf('15') === 0 || d.indexOf('16') === 0 || d.indexOf('18') === 0) {
      if (d.length <= 4) return d;
      return d.slice(0, 4) + '-' + d.slice(4, 8);
    }
    if (d.length <= 3) return d;
    if (d.length <= 7) return d.slice(0, 3) + '-' + d.slice(3);
    return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7, 11);
  }

  var form = document.getElementById('reserveForm');
  var nameInput = document.getElementById('nameInput');
  var phoneInput = document.getElementById('phoneInput');
  var dateInput = document.getElementById('dateInput');
  var timeInput = document.getElementById('timeInput');
  var memoInput = document.getElementById('memoInput');
  var consentCheck = document.getElementById('consentCheck');
  var submitBtn = document.getElementById('submitBtn');
  var targetInputs = Array.prototype.slice.call(document.querySelectorAll('input[name="target"]'));

  if (!form) return;

  /* ---------------- 방문 희망일 (선택 창 + 원클릭 선택) ---------------- */
  var WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function ymd(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  var dateModal = document.getElementById('dateModal');
  var dateModalClose = document.getElementById('dateModalClose');
  var dateTrigger = document.getElementById('dateTrigger');
  var dateTriggerText = document.getElementById('dateTriggerText');
  var dateClearBtn = document.getElementById('dateClearBtn');
  var calDaysGrid = document.getElementById('calDaysGrid');
  var calTitle = document.getElementById('dateModalTitle');
  var calPrevBtn = document.getElementById('calPrevBtn');
  var calNextBtn = document.getElementById('calNextBtn');

  var todayDate = new Date();
  todayDate.setHours(0, 0, 0, 0);
  var maxDate = new Date(todayDate.getTime());
  maxDate.setDate(maxDate.getDate() + 90);

  var viewYear = todayDate.getFullYear();
  var viewMonth = todayDate.getMonth();

  function setDate(value) {
    if (dateInput) dateInput.value = value || '';
    if (dateTrigger && dateTriggerText) {
      if (value) {
        var parts = value.split('-');
        var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        var label = isNaN(d.getTime()) ? value :
          (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + WEEKDAY[d.getDay()] + ')';
        dateTriggerText.textContent = label;
        dateTrigger.classList.add('has-val');
      } else {
        dateTriggerText.textContent = '날짜를 선택하세요';
        dateTrigger.classList.remove('has-val');
      }
    }
  }

  function renderCalendar() {
    if (!calDaysGrid || !calTitle) return;
    calTitle.textContent = viewYear + '년 ' + (viewMonth + 1) + '월';

    var firstDay = new Date(viewYear, viewMonth, 1).getDay();
    var lastDate = new Date(viewYear, viewMonth + 1, 0).getDate();

    var minMonth = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
    var currentMonth = new Date(viewYear, viewMonth, 1);
    var limitMonth = new Date(maxDate.getFullYear(), maxDate.getMonth(), 1);

    if (calPrevBtn) calPrevBtn.disabled = currentMonth <= minMonth;
    if (calNextBtn) calNextBtn.disabled = currentMonth >= limitMonth;

    calDaysGrid.innerHTML = '';

    for (var e = 0; e < firstDay; e++) {
      var emptyCell = document.createElement('span');
      emptyCell.className = 'cday is-empty';
      emptyCell.setAttribute('aria-hidden', 'true');
      calDaysGrid.appendChild(emptyCell);
    }

    var selectedVal = dateInput ? dateInput.value : '';

    for (var day = 1; day <= lastDate; day++) {
      var curDate = new Date(viewYear, viewMonth, day);
      var curYmd = ymd(curDate);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cday';
      btn.textContent = String(day);
      btn.setAttribute('data-ymd', curYmd);

      var dayOfWeek = curDate.getDay();
      if (dayOfWeek === 0) btn.classList.add('is-sun');
      else if (dayOfWeek === 6) btn.classList.add('is-sat');

      if (curYmd === ymd(todayDate)) btn.classList.add('is-today');
      if (curYmd === selectedVal) {
        btn.classList.add('is-selected');
        btn.setAttribute('aria-pressed', 'true');
      }

      if (curDate < todayDate || curDate > maxDate) {
        btn.disabled = true;
      } else {
        btn.addEventListener('click', function () {
          var picked = this.getAttribute('data-ymd');
          setDate(picked);
          closeModal(dateModal);
        });
      }

      calDaysGrid.appendChild(btn);
    }
  }

  if (calPrevBtn) {
    calPrevBtn.addEventListener('click', function () {
      viewMonth -= 1;
      if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
      renderCalendar();
    });
  }
  if (calNextBtn) {
    calNextBtn.addEventListener('click', function () {
      viewMonth += 1;
      if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
      renderCalendar();
    });
  }

  if (dateTrigger && dateModal) {
    dateTrigger.addEventListener('click', function () {
      if (dateInput && dateInput.value) {
        var p = dateInput.value.split('-');
        if (p.length === 3) {
          viewYear = Number(p[0]);
          viewMonth = Number(p[1]) - 1;
        }
      } else {
        viewYear = todayDate.getFullYear();
        viewMonth = todayDate.getMonth();
      }
      renderCalendar();
      openModal(dateModal);
    });
  }
  if (dateModalClose && dateModal) {
    dateModalClose.addEventListener('click', function () { closeModal(dateModal); });
  }
  if (dateClearBtn && dateModal) {
    dateClearBtn.addEventListener('click', function () {
      setDate('');
      closeModal(dateModal);
    });
  }

  function visitDateLabel() {
    if (!dateInput || !dateInput.value) return '';
    var parts = dateInput.value.split('-');
    if (parts.length !== 3) return dateInput.value;
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (isNaN(d.getTime())) return dateInput.value;
    return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' +
      WEEKDAY[d.getDay()] + ')';
  }

  /* ---------------- 방문 희망시간 (선택 창 + 30분 단위) ---------------- */
  var timeModal = document.getElementById('timeModal');
  var timeModalClose = document.getElementById('timeModalClose');
  var timeTrigger = document.getElementById('timeTrigger');
  var timeTriggerText = document.getElementById('timeTriggerText');
  var timeClearBtn = document.getElementById('timeClearBtn');
  var timeBtns = Array.prototype.slice.call(document.querySelectorAll('.tbtn'));
  function setTime(value) {
    timeBtns.forEach(function (b) {
      var on = b.getAttribute('data-time') === value;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (timeInput) timeInput.value = value;
    if (timeTrigger && timeTriggerText) {
      if (value) {
        timeTriggerText.textContent = value;
        timeTrigger.classList.add('has-val');
      } else {
        timeTriggerText.textContent = '시간을 선택하세요';
        timeTrigger.classList.remove('has-val');
      }
    }
  }
  if (timeTrigger && timeModal) {
    timeTrigger.addEventListener('click', function () { openModal(timeModal); });
  }
  if (timeModalClose && timeModal) {
    timeModalClose.addEventListener('click', function () { closeModal(timeModal); });
  }
  if (timeClearBtn && timeModal) {
    timeClearBtn.addEventListener('click', function () {
      setTime('');
      closeModal(timeModal);
    });
  }
  timeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var v = btn.getAttribute('data-time');
      setTime(v);
      closeModal(timeModal);
    });
  });

  /* ---------------- 연락처 입력 ---------------- */
  if (phoneInput) {
    phoneInput.addEventListener('input', function () {
      var el = phoneInput;
      var caret = el.selectionStart || 0;
      var digitsBefore = el.value.slice(0, caret).replace(/[^0-9]/g, '').length;
      var formatted = formatPhone(el.value);
      el.value = formatted;
      var pos = 0, seen = 0;
      while (pos < formatted.length && seen < digitsBefore) {
        if (/[0-9]/.test(formatted.charAt(pos))) seen += 1;
        pos += 1;
      }
      try { el.setSelectionRange(pos, pos); } catch (err) { /* noop */ }
    });
    phoneInput.addEventListener('blur', function () {
      if (phoneInput.value.replace(/[^0-9]/g, '').length >= 9) hideError('errPhone');
    });
  }
  if (nameInput) {
    nameInput.addEventListener('input', function () {
      if (nameInput.value.trim().length >= 2) hideError('errName');
    });
  }
  if (consentCheck) {
    consentCheck.addEventListener('change', function () {
      if (consentCheck.checked) hideError('errConsent');
    });
  }
  targetInputs.forEach(function (input) {
    input.addEventListener('change', function () { updateSubmitLabel(); });
  });

  /* ---------------- 오류 표시 ---------------- */
  function showError(id, msg) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }
  function hideError(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    el.textContent = '';
  }
  function clearErrors() {
    hideError('errName');
    hideError('errPhone');
    hideError('errConsent');
    if (nameInput) nameInput.removeAttribute('aria-invalid');
    if (phoneInput) phoneInput.removeAttribute('aria-invalid');
  }

  /* ---------------- 개인정보 동의 모달 ---------------- */
  var policyModal = document.getElementById('policyModal');
  var policyOpen = document.getElementById('policyOpen');
  var policyClose = document.getElementById('policyClose');
  var policyOk = document.getElementById('policyOk');
  if (policyOpen) policyOpen.addEventListener('click', function () { openModal(policyModal); });
  [policyClose, policyOk].forEach(function (b) {
    if (b) b.addEventListener('click', function () { closeModal(policyModal); });
  });

  /* ---------------- 신청 완료 모달 ---------------- */
  var modal = document.getElementById('confirmModal');
  var modalTitle = document.getElementById('modalTitle');
  var modalSub = document.getElementById('modalSub');
  var modalIcon = document.getElementById('modalIcon');
  var modalInfo = document.getElementById('modalInfo');
  var modalConfirm = document.getElementById('modalConfirm');
  var modalCall = document.getElementById('modalCall');
  var modalDetails = document.getElementById('modalDetails');
  var modalNote = document.getElementById('modalNote');
  var modalCloseBtn = document.getElementById('modalClose');

  if (modalCloseBtn) modalCloseBtn.addEventListener('click', function () { closeModal(modal); });
  if (modalConfirm) modalConfirm.addEventListener('click', function () { closeModal(modal); });
  [dateModal, timeModal, policyModal, modal].forEach(function (m) {
    if (!m) return;
    m.addEventListener('click', function (e) {
      if (e.target === m) closeModal(m);
    });
  });

  document.addEventListener('keydown', function (e) {
    if (openModalEl === lightbox) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); return; }
    }
    if (e.key === 'Escape') {
      if (openModalEl) closeModal(openModalEl);
      return;
    }
    if (!openModalEl || e.key !== 'Tab') return;
    var focusables = Array.prototype.filter.call(
      openModalEl.querySelectorAll('a[href],button:not([disabled]),input:not([disabled])'),
      function (el) { return !el.hidden && el.offsetParent !== null; }
    );
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* ---------------- 알림 전송 ---------------- */
  var SEND_TIMEOUT = 30000;

  function postNotification(payload) {
    var controller = ('AbortController' in window) ? new AbortController() : null;
    var timer = null;
    if (controller) {
      timer = setTimeout(function () { controller.abort(); }, SEND_TIMEOUT);
    }
    return fetch(NOTIFICATION_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      return res.text().then(function (raw) {
        var data = null;
        try { data = raw ? JSON.parse(raw) : null; } catch (err) { data = null; }
        if (res.ok && data && data.success === true) {
          return { status: 'sent' };
        }
        var message = data && data.message ? String(data.message) : '';
        return {
          status: 'failed',
          reason: /activat/i.test(message) ? 'activation' : 'http',
          detail: 'HTTP ' + res.status
        };
      });
    }).catch(function (err) {
      var reason = 'network';
      if (window.location && window.location.protocol === 'file:') reason = 'file';
      else if (err && err.name === 'AbortError') reason = 'timeout';
      return { status: 'failed', reason: reason, detail: String(err && err.message ? err.message : err) };
    }).then(function (result) {
      if (timer) clearTimeout(timer);
      return result;
    });
  }

  function sendNotification(payload) {
    if (!NOTIFICATION_ENDPOINT) return Promise.resolve({ status: 'disabled' });
    return postNotification(payload);
  }

  function selectedTarget() {
    for (var i = 0; i < targetInputs.length; i += 1) {
      if (targetInputs[i].checked) return targetInputs[i].value;
    }
    return '제일풍경채 + 호반써밋 동시 관람';
  }

  function updateSubmitLabel() {
    if (!submitBtn || submitBtn.disabled) return;
    var t = selectedTarget();
    if (t.indexOf('동시') > -1) submitBtn.textContent = '동시 관람 예약 신청하기';
    else submitBtn.textContent = t + ' 방문예약 신청하기';
  }

  function renderModalDetails(rows) {
    modalDetails.textContent = '';
    rows.forEach(function (row) {
      var div = document.createElement('div');
      var dt = document.createElement('dt');
      var dd = document.createElement('dd');
      dt.textContent = row[0];
      dd.textContent = row[1];
      div.appendChild(dt);
      div.appendChild(dd);
      modalDetails.appendChild(div);
    });
  }

  function fallbackNote(result) {
    if (result.reason === 'file') {
      return '파일로 바로 열어 미리보기 중이라 자동 접수가 차단되었습니다. 웹 주소로 열면 자동 접수됩니다. 지금 신청하시려면 ' +
        SALES_PHONE + '로 전화해 주세요.';
    }
    if (result.reason === 'activation') {
      return '메일 알림 연동이 아직 활성화되지 않아 자동 접수가 되지 않았습니다. ' +
        SALES_PHONE + '로 전화해 주세요.';
    }
    return '네트워크 연결이 끊겼거나 전송이 차단되어 자동 접수가 되지 않았습니다. ' +
      SALES_PHONE + '로 전화해 주세요.';
  }

  function setModalState(result, rows) {
    renderModalDetails(rows);
    if (result.status === 'sent') {
      modalIcon.classList.remove('is-warn');
      modalTitle.textContent = '방문예약 신청이 접수되었습니다';
      modalSub.textContent = '담당자가 확인 후 바로 연락드리겠습니다.';
      modalNote.hidden = true;
      modalNote.textContent = '';
      modalInfo.hidden = false;
      modalInfo.textContent = '문의 ' + SALES_PHONE;
      modalCall.hidden = true;
      modalConfirm.textContent = '확인';
    } else {
      modalIcon.classList.add('is-warn');
      modalTitle.textContent = '자동 접수가 완료되지 않았습니다';
      modalSub.textContent = '아래 번호로 연락 주시면 바로 등록해 드립니다.';
      modalNote.hidden = false;
      modalNote.textContent = fallbackNote(result);
      modalInfo.hidden = true;
      modalCall.hidden = false;
      modalConfirm.textContent = '닫기';
    }
  }

  /* ---------------- 제출 ---------------- */
  var submitting = false;

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (submitting) return;
    clearErrors();

    var name = nameInput.value.trim();
    var digits = phoneInput.value.replace(/[^0-9]/g, '');
    var ok = true;
    var firstBad = null;

    if (name.length < 2) {
      showError('errName', '성함을 2자 이상 입력해 주세요.');
      nameInput.setAttribute('aria-invalid', 'true');
      ok = false;
      firstBad = firstBad || nameInput;
    }
    if (digits.length < 9 || digits.length > 11) {
      showError('errPhone', '연락처를 다시 확인해 주세요. (숫자 10~11자리)');
      phoneInput.setAttribute('aria-invalid', 'true');
      ok = false;
      firstBad = firstBad || phoneInput;
    }
    if (!consentCheck.checked) {
      showError('errConsent', '개인정보 수집 및 이용에 동의해 주세요.');
      ok = false;
      firstBad = firstBad || consentCheck;
    }
    if (!ok) {
      if (firstBad && firstBad.focus) firstBad.focus();
      return;
    }

    var target = selectedTarget();
    var dateLabel = visitDateLabel() || '미지정';
    var timeLabel = (timeInput && timeInput.value) || '미지정';
    var memo = (memoInput && memoInput.value.trim()) || '미지정';

    var rows = [
      ['관람 단지', target],
      ['이름', name],
      ['연락처', formatPhone(digits)]
    ];
    var when = '';
    if (dateLabel !== '미지정') when = dateLabel;
    if (timeLabel !== '미지정') when += (when ? ' ' : '') + timeLabel;
    if (when) rows.push(['방문 희망', when]);

    /* modelhousepage-reserve Apps Script 웹앱으로 바로 전송
       단지명(site) 필드: [첨단3지구 동시관람] <선택한 관람 단지> */
    var sendPayload = {
      site: SITE_PREFIX + target,
      name: name,
      phone: formatPhone(digits),
      visitDate: dateLabel,
      visitTime: timeLabel,
      message: memo
    };

    submitting = true;
    var originalLabel = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = '등록 중…';

    sendNotification(sendPayload).then(function (result) {
      submitting = false;
      submitBtn.disabled = false;
      if (result.status === 'sent') {
        updateSubmitLabel();
      } else {
        submitBtn.textContent = originalLabel;
      }
      setModalState(result, rows);
      openModal(modal);
    });
  });
  updateSubmitLabel();

  /* ---------------- 등장 애니메이션 ---------------- */
  function revealInside(root) {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.reveal'), function (el) {
      el.classList.add('in');
    });
  }

  function markOrganic() {
    Array.prototype.forEach.call(document.querySelectorAll('.sec-h, .cmp-wrap, .tabs, .p-head, .p-facts, .p-sub, .plans-grid, .duo, .zoom-fig--wide, .p-points, .gal, .p-link, .tour-lead, .steps li, .tour-note, .form-card'), function (el) {
      el.classList.add('reveal');
    });
  }
  markOrganic();

  var revealEls = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.04 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('in'); });
  }
})();
