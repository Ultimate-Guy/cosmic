/*
 * Cosmic GameMonetize ad suppressor.
 *
 * The targeted window.sdk.showBanner override was the method verified to
 * suppress the unwanted interstitial in Cosmic's Basket/Soccer Random test.
 * Keep this deliberately narrow: do not block scripts, frames, network
 * requests, popups, controls, fullscreen, or game startup.
 */
(function cosmicGameMonetizeSuppressor() {
  'use strict';

  const INSTALL_MARK = '__cosmicGameMonetizeSuppressorV1';
  const PATCH_MARK = '__cosmicGameMonetizeShowBannerSuppressedV1';

  if (window[INSTALL_MARK]) return;
  try {
    Object.defineProperty(window, INSTALL_MARK, {
      configurable: false,
      enumerable: false,
      value: true
    });
  } catch (_) {
    window[INSTALL_MARK] = true;
  }

  let logged = false;

  function patchSdk() {
    let sdk;
    try {
      sdk = window.sdk;
    } catch (_) {
      return false;
    }

    if (!sdk || (typeof sdk !== 'object' && typeof sdk !== 'function')) {
      return false;
    }

    let showBanner;
    try {
      showBanner = sdk.showBanner;
    } catch (_) {
      return false;
    }

    if (typeof showBanner !== 'function' || showBanner[PATCH_MARK]) {
      return false;
    }

    function suppressGameMonetizeBanner() {
      if (!logged) {
        logged = true;
        try {
          console.info('[Cosmic] Suppressed GameMonetize showBanner call.');
        } catch (_) {}
      }

      // No exception, pause, or input changes: let the game continue.
      return undefined;
    }

    try {
      Object.defineProperty(suppressGameMonetizeBanner, PATCH_MARK, {
        configurable: false,
        enumerable: false,
        value: true
      });
      sdk.showBanner = suppressGameMonetizeBanner;
      return sdk.showBanner === suppressGameMonetizeBanner;
    } catch (_) {
      return false;
    }
  }

  // Patch immediately if the SDK already exists.
  patchSdk();

  // The SDK may load late or attach showBanner after assigning window.sdk.
  // Poll during startup, then stop rather than leaving a permanent timer.
  let attempts = 0;
  const timer = window.setInterval(function () {
    patchSdk();
    attempts += 1;

    if (attempts >= 1200) {
      window.clearInterval(timer);
    }
  }, 100);
})();
