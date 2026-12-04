/* VisaMigrate / OZ Sponsor Jobs — PWA install helper
 *
 * - Registers /service-worker.js
 * - Injects manifest / theme-color / Apple meta tags if a page lacks them
 * - Shows a mobile-only install banner (delayed, dismissible, 14-day
 *   cooldown, never when already installed)
 * - Counts installs anonymously in GA4 (no personal data in events)
 */
(function () {
  'use strict';

  if (window.__visaMigratePwaLoaded) return;
  window.__visaMigratePwaLoaded = true;

  var DISMISS_KEY = 'vm_pwa_banner_dismissed_at';
  var COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
  var SHOW_DELAY_MS = 8000; // let the reader settle before asking
  var deferredPrompt = null;
  var bannerEl = null;

  /* ---------- GA4 (anonymous counts only) ---------- */
  function track(eventName, params) {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, params || {});
      }
    } catch (e) { /* analytics must never break the page */ }
  }

  /* ---------- Head tags (only if missing) ---------- */
  function ensureHeadTags() {
    var head = document.head;
    if (!head) return;

    if (!document.querySelector('link[rel="manifest"]')) {
      var manifest = document.createElement('link');
      manifest.rel = 'manifest';
      manifest.href = '/manifest.webmanifest';
      head.appendChild(manifest);
    }
    if (!document.querySelector('meta[name="theme-color"]')) {
      var theme = document.createElement('meta');
      theme.name = 'theme-color';
      theme.content = '#002b49';
      head.appendChild(theme);
    }
    var appleTags = [
      ['mobile-web-app-capable', 'yes'],
      ['apple-mobile-web-app-capable', 'yes'],
      ['apple-mobile-web-app-status-bar-style', 'black-translucent'],
      ['apple-mobile-web-app-title', 'OZ Jobs']
    ];
    appleTags.forEach(function (pair) {
      if (!document.querySelector('meta[name="' + pair[0] + '"]')) {
        var meta = document.createElement('meta');
        meta.name = pair[0];
        meta.content = pair[1];
        head.appendChild(meta);
      }
    });
    if (!document.querySelector('link[rel="apple-touch-icon"]')) {
      var touch = document.createElement('link');
      touch.rel = 'apple-touch-icon';
      touch.href = '/assets/icon-192.png';
      head.appendChild(touch);
    }
  }

  /* ---------- Service worker ---------- */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/service-worker.js').catch(function () {
        /* install features simply stay unavailable */
      });
    });
  }

  /* ---------- Environment checks ---------- */
  function isStandalone() {
    return (window.matchMedia &&
      window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
  }

  function isMobile() {
    return window.matchMedia &&
      window.matchMedia('(max-width: 820px)').matches &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }

  function isIosSafari() {
    var ua = navigator.userAgent || '';
    var iOS = /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var webkit = /WebKit/.test(ua);
    var notSafari = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    return iOS && webkit && !notSafari;
  }

  function inCooldown() {
    try {
      var at = parseInt(window.localStorage.getItem(DISMISS_KEY) || '0', 10);
      return at > 0 && (Date.now() - at) < COOLDOWN_MS;
    } catch (e) {
      return false;
    }
  }

  function rememberDismissal() {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch (e) { /* private mode: banner may reappear next visit */ }
  }

  /* ---------- Banner ---------- */
  function removeBanner() {
    if (bannerEl && bannerEl.parentNode) bannerEl.parentNode.removeChild(bannerEl);
    bannerEl = null;
  }

  function showBanner(mode) {
    // mode: 'prompt' (native install available) or 'ios' (instructions)
    if (bannerEl || isStandalone() || !isMobile() || inCooldown()) return;
    if (!document.body) return;

    bannerEl = document.createElement('div');
    bannerEl.setAttribute('role', 'dialog');
    bannerEl.setAttribute('aria-label', 'Install the OZ Sponsor Jobs app');
    bannerEl.style.cssText = [
      'position:fixed', 'left:12px', 'right:12px', 'bottom:12px',
      'z-index:2147483000', 'background:#002b49', 'color:#fff',
      'border-radius:16px', 'padding:16px',
      'box-shadow:0 10px 32px rgba(0,0,0,.35)',
      'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'
    ].join(';');

    var actionHtml = mode === 'ios'
      ? '<p style="margin:10px 0 0;font-size:14px;line-height:1.5;color:#cfe0ee">' +
        'Tap <strong style="color:#fff">Share</strong>, then ' +
        '<strong style="color:#fff">Add to Home Screen</strong>.</p>'
      : '<button type="button" id="vm-pwa-install-btn" style="' +
        'margin-top:12px;background:#e03c31;color:#fff;border:0;' +
        'border-radius:999px;padding:12px 22px;font-size:15px;' +
        'font-weight:700;cursor:pointer;width:100%">' +
        'Install the free app</button>';

    bannerEl.innerHTML =
      '<button type="button" id="vm-pwa-close-btn" aria-label="Dismiss" style="' +
        'position:absolute;top:6px;right:10px;background:none;border:0;' +
        'color:#cfe0ee;font-size:22px;line-height:1;cursor:pointer;' +
        'padding:6px">&times;</button>' +
      '<div style="display:flex;gap:12px;align-items:flex-start;padding-right:24px">' +
        '<img src="/assets/icon-192.png" alt="" width="48" height="48" ' +
          'style="border-radius:11px;flex:0 0 auto">' +
        '<div>' +
          '<strong style="font-size:16px">Never miss a sponsorship job</strong>' +
          '<p style="margin:4px 0 0;font-size:14px;line-height:1.5;color:#cfe0ee">' +
            'Install OZ Sponsor Jobs for one-tap access to new 482, 186 ' +
            'and 494 jobs. It is free, and no account or personal details ' +
            'are needed to install — installs are only counted anonymously.' +
          '</p>' +
        '</div>' +
      '</div>' + actionHtml;

    document.body.appendChild(bannerEl);

    if (mode === 'ios') {
      track('pwa_ios_instructions_shown');
    } else {
      track('pwa_install_prompt_shown');
    }

    document.getElementById('vm-pwa-close-btn')
      .addEventListener('click', function () {
        rememberDismissal();
        removeBanner();
      });

    var installBtn = document.getElementById('vm-pwa-install-btn');
    if (installBtn) {
      installBtn.addEventListener('click', function () {
        track('pwa_install_click');
        if (!deferredPrompt) { removeBanner(); return; }
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function (choice) {
          track('pwa_install_outcome', {
            outcome: choice && choice.outcome ? choice.outcome : 'unknown'
          });
          if (!choice || choice.outcome !== 'accepted') rememberDismissal();
          deferredPrompt = null;
          removeBanner();
        }).catch(function () {
          deferredPrompt = null;
          removeBanner();
        });
      });
    }
  }

  function scheduleBanner(mode) {
    window.setTimeout(function () { showBanner(mode); }, SHOW_DELAY_MS);
  }

  /* ---------- Install events ---------- */
  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredPrompt = event;
    scheduleBanner('prompt');
  });

  window.addEventListener('appinstalled', function () {
    track('pwa_installed');
    deferredPrompt = null;
    removeBanner();
  });

  /* ---------- Boot ---------- */
  ensureHeadTags();
  registerServiceWorker();

  // iOS Safari never fires beforeinstallprompt: show instructions instead.
  if (isIosSafari() && !isStandalone()) scheduleBanner('ios');
})();
