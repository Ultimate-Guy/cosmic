/*
 * Cosmic GameMonetize ad suppressor.
 *
 * This intentionally targets only the SDK method that was verified to trigger
 * the unwanted GameMonetize interstitial in Cosmic's Soccer/Basket Random test:
 * window.sdk.showBanner(). It does not block scripts, frames, network requests,
 * popups, input, fullscreen, or game startup.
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

  function patchSdk(candidate) {
    if (!candidate || (typeof candidate !== 'object' && typeof candidate !== 'function')) {
      return false;
    }

    let original;
    try {
      original = candidate.showBanner;
    } catch (_) {
      return false;
    }

    if (typeof original !== 'function' || original[PATCH_MARK]) {
      return !!(original && original[PATCH_MARK]);
    }

    function suppressGameMonetizeBanner() {
      if (!logged) {
        logged = true;
        try {
          console.info('[Cosmic] Suppressed GameMonetize showBanner call.');
        } catch (_) {}
      }
      // Preserve normal game startup; do not pause, throw, or block gameplay.
      return undefined;
    }

    try {
      Object.defineProperty(suppressGameMonetizeBanner, PATCH_MARK, {
        configurable: false,
        enumerable: false,
        value: true
      });
      Object.defineProperty(suppressGameMonetizeBanner, '__cosmicOriginalShowBanner', {
        configurable: false,
        enumerable: false,
        value: original
      });
    } catch (_) {}

    try {
      candidate.showBanner = suppressGameMonetizeBanner;
    } catch (_) {}

    try {
      if (candidate.showBanner === suppressGameMonetizeBanner) return true;
    } catch (_) {}

    // Some SDKs expose a configurable method property without a working setter.
    try {
      const descriptor = Object.getOwnPropertyDescriptor(candidate, 'showBanner');
      if (!descriptor || descriptor.configurable) {
        Object.defineProperty(candidate, 'showBanner', {
          configurable: true,
          enumerable: descriptor ? descriptor.enumerable : true,
          writable: true,
          value: suppressGameMonetizeBanner
        });
        return candidate.showBanner === suppressGameMonetizeBanner;
      }
    } catch (_) {}

    return false;
  }

  function safelyPatchCurrentSdk() {
    try {
      return patchSdk(window.sdk);
    } catch (_) {
      return false;
    }
  }

  // Patch an SDK that was created before this helper loaded.
  safelyPatchCurrentSdk();

  // Catch the common case where an SDK assigns window.sdk during startup.
  // The original descriptor's getter/setter semantics are retained when possible.
  try {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'sdk');
    const canWrap = !descriptor ||
      (descriptor.configurable === true &&
        ('value' in descriptor ? descriptor.writable !== false : true));

    if (canWrap) {
      let storedValue = descriptor && 'value' in descriptor
        ? descriptor.value
        : undefined;
      const originalGet = descriptor && descriptor.get;
      const originalSet = descriptor && descriptor.set;

      Object.defineProperty(window, 'sdk', {
        configurable: true,
        enumerable: descriptor ? descriptor.enumerable : true,
        get: function () {
          if (originalGet) return originalGet.call(this);
          return storedValue;
        },
        set: function (nextValue) {
          if (originalSet) originalSet.call(this, nextValue);
          else storedValue = nextValue;

          try {
            patchSdk(originalGet ? originalGet.call(this) : storedValue);
          } catch (_) {}
        }
      });

      safelyPatchCurrentSdk();
    }
  } catch (_) {
    // The SDK can still be patched by the polling fallback below.
  }

  // Some SDKs create the sdk object first and attach showBanner later. Keep
  // checking during startup, but stop after two minutes to avoid a permanent timer.
  let attempts = 0;
  const timer = window.setInterval(function () {
    safelyPatchCurrentSdk();
    attempts += 1;

    if (attempts >= 1200) {
      window.clearInterval(timer);
    }
  }, 100);
})();
