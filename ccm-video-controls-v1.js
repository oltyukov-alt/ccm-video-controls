
(() => {
  if (window.__ccmPromoControlsV5) return;
  window.__ccmPromoControlsV5 = true;

  const ROOT = '#ccm-hero';
  const VIDEO = '#ccm-promo-video';
  let userPaused = false;
  const boundVideos = new WeakSet();
  const autoplayState = new WeakMap();

  const logAutoplay = (status, details = {}) => {
    console.warn(
      'CCM_AUTOPLAY_' + status.replace(/[^a-z0-9_-]/gi, '_'),
      JSON.stringify(details)
    );
  };

  const getRoot = () => document.querySelector(ROOT);

  const getVideo = () => {
    const root = getRoot();
    return root ? root.querySelector(VIDEO) : null;
  };

  const update = (video = getVideo()) => {
    if (!video) return;
    const root = video.closest(ROOT);
    if (!root) return;

    const sound = root.querySelector('[data-ccm-action="sound"]');
    const play = root.querySelector('[data-ccm-action="play"]');

    if (sound) {
      sound.textContent = video.muted ? 'ЗВУК ВЫКЛ.' : 'ЗВУК ВКЛ.';
      sound.setAttribute('aria-label', video.muted ? 'Включить звук' : 'Выключить звук');
      sound.setAttribute('aria-pressed', video.muted ? 'false' : 'true');
    }

    if (play) {
      play.textContent = video.paused ? '▶' : 'Ⅱ';
      play.setAttribute('aria-label', video.paused ? 'Воспроизвести видео' : 'Пауза видео');
    }
  };

  const tryAutoplay = (video, reason = 'unspecified') => {
    if (!video || userPaused || !video.isConnected || !video.paused) return;

    let state = autoplayState.get(video);
    if (!state) {
      state = { pending: false, attempts: 0, lastError: null };
      autoplayState.set(video, state);
    }

    if (state.pending || state.attempts >= 5) return;

    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;

    state.pending = true;
    state.attempts += 1;

    let result;

    try {
      result = video.play();
    } catch (error) {
      state.pending = false;
      state.lastError = error;

      logAutoplay('play_threw', {
        reason,
        attempt: state.attempts,
        name: error && error.name,
        message: error && error.message
      });

      update(video);
      return;
    }

    if (result && typeof result.then === 'function') {
      result.then(() => {
        state.pending = false;
        state.lastError = null;
        logAutoplay('started', { reason, attempt: state.attempts });
        update(video);
      }).catch((error) => {
        state.pending = false;
        state.lastError = error;

        logAutoplay('blocked', {
          reason,
          attempt: state.attempts,
          name: error && error.name,
          message: error && error.message
        });

        update(video);
      });
    } else {
      state.pending = false;
      update(video);
    }
  };

  const bindVideo = (video) => {
    if (!video || boundVideos.has(video)) return;

    boundVideos.add(video);

    video.controls = false;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;

    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');

    ['loadeddata', 'canplay', 'playing', 'play', 'pause', 'volumechange', 'ended', 'error']
      .forEach((name) => {
        video.addEventListener(name, () => update(video));
      });

    video.addEventListener('loadeddata', () => tryAutoplay(video, 'loadeddata'));
    video.addEventListener('canplay', () => tryAutoplay(video, 'canplay'));
    video.addEventListener('canplaythrough', () => tryAutoplay(video, 'canplaythrough'));

    video.addEventListener('playing', () => {
      const state = autoplayState.get(video);
      if (state) {
        state.pending = false;
        state.lastError = null;
      }
    });

    video.addEventListener('dblclick', (event) => {
      event.preventDefault();
      event.stopPropagation();
    }, true);

    video.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
    }, true);

    tryAutoplay(video, 'bind');
    update(video);
  };

  document.addEventListener('click', (event) => {
    const button = event.target && event.target.closest
      ? event.target.closest(ROOT + ' [data-ccm-action]')
      : null;

    if (!button) return;

    const root = button.closest(ROOT);
    const video = root && root.querySelector(VIDEO);

    if (!video) return;

    event.preventDefault();
    event.stopPropagation();

    if (button.dataset.ccmAction === 'sound') {
      video.muted = !video.muted;
      video.defaultMuted = video.muted;
      video.volume = 1;

      if (!video.muted) {
        userPaused = false;
        const result = video.play();

        if (result && typeof result.catch === 'function') {
          result.catch(() => update(video));
        }
      }
    } else if (button.dataset.ccmAction === 'play') {
      if (video.paused) {
        userPaused = false;
        const result = video.play();

        if (result && typeof result.catch === 'function') {
          result.catch(() => update(video));
        }
      } else {
        userPaused = true;
        video.pause();
      }
    }

    update(video);
  }, true);

  const scan = () => {
    const video = getVideo();
    if (video) bindVideo(video);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scan, { once: true });
  } else {
    scan();
  }

  window.addEventListener('load', () => {
    const video = getVideo();
    if (video) tryAutoplay(video, 'window-load');
  }, { once: true });

  window.addEventListener('pageshow', () => {
    const video = getVideo();
    if (video) tryAutoplay(video, 'pageshow');
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const video = getVideo();
    if (video) tryAutoplay(video, 'visibility-visible');
  });

  const observer = new MutationObserver(scan);

  const observe = () => {
    if (document.documentElement) {
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true
      });
      scan();
    }
  };

  observe();
})();
