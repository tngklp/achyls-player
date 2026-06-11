/**
 * Achyls Fansub — Main Player Setup
 */
class AchylsPlayer {
  /**
   * @param {object} options
   * @param {string} options.videoSelector - CSS selector for <video> element
   * @param {string} options.containerSelector - Player container
   * @param {string} options.jsonUrl - Episode metadata JSON URL (required)
   * @param {object} options.playerOptions - Extra Plyr options to merge
   */
  constructor(options = {}) {
    this.videoSelector = options.videoSelector || '#achyls-video';
    this.containerSelector = options.containerSelector || '.achyls-player-container';
    this.jsonUrl = options.jsonUrl || null;

    // Base configuration
    this.plyrConfig = {
      // Controls layout (Turkish labels via i18n)
      controls: [
        'play-large',
        'play',
        'progress',
        'current-time',
        'mute',
        'volume',
        'captions',
        'settings',
        'pip',
        'airplay',
        'fullscreen',
      ],
      // Settings menu items
      settings: ['captions', 'quality', 'speed', 'loop'],
      // Quality options — uses 'forced' mode when hls.js is active
      quality: {
        default: -1,
        options: [-1, 1080, 720, 480],
        forced: false,
      },
      // Speed options
      speed: {
        selected: 1,
        options: [0.5, 0.75, 1, 1.25, 1.5, 2],
      },
      // Captions defaults — Turkish first
      captions: {
        active: true,
        language: 'tr',
        update: true,
      },
      // Turkish i18n
      i18n: typeof PlyrI18nTR !== 'undefined' ? PlyrI18nTR : {},
      // Markers enabled (configured later via EpisodeLoader)
      markers: {
        enabled: true,
        points: [],
      },
      // Player behavior
      seekTime: 10,
      volume: 1,
      clickToPlay: true,
      disableContextMenu: true,
      hideControls: true,
      resetOnEnd: false,
      keyboard: { focused: true, global: false },
      tooltips: { controls: false, seek: true },
      invertTime: false,
      toggleInvert: true,
      // Storage for user preferences
      storage: { enabled: true, key: 'achyls-player' },
      // Fullscreen
      fullscreen: { enabled: true, fallback: true, iosNative: false },
      // Ads disabled
      ads: { enabled: false },
    };

    // Merge user-provided options
    if (options.playerOptions) {
      Object.assign(this.plyrConfig, options.playerOptions);
    }

    this._init();
  }

  _init() {
    // Find the video element
    const videoEl = document.querySelector(this.videoSelector);
    if (!videoEl) {
      console.error('AchylsPlayer: video element not found:', this.videoSelector);
      return;
    }

    // Add CSS class for our custom styles
    videoEl.classList.add('achyls-player');

    // Initialize
    if (this.jsonUrl) {
      // When using HLS (EpisodeLoader), enable forced quality mode
      this.plyrConfig.quality.forced = true;
      this.plyrConfig.quality.onChange = (level) => {
        console.log('AchylsPlayer: quality selected, waiting for hls.js levels', level);
      };
    }
    this.plyr = new Plyr(videoEl, this.plyrConfig);

    this.plyr.on('ready', () => {
      console.log('AchylsPlayer: Plyr ready');
      this._setupExtensions();
      this._setupGlobalKeyboard();
    });

    // Load episode data if URL provided
    if (this.jsonUrl) {
      this._loadEpisode();
    }
  }

  _setupExtensions() {
    const container = document.querySelector(this.containerSelector);

    // Subtitle style customizer
    if (!this.subtitleStyler) {
      this.subtitleStyler = new SubtitleStyler(this.plyr, '.achyls-player');
    }
    this.subtitleStyler.mount(container);

    // Add data attributes to marker elements for CSS styling
    this._patchMarkers();
  }

  async _loadEpisode() {
    this.episodeLoader = new EpisodeLoader(this.plyr, this.jsonUrl, {
      containerSelector: this.containerSelector,
    });

    try {
      await this.episodeLoader.load();
    } catch (err) {
      console.error('AchylsPlayer: episode load failed', err);
    }
  }

  /**
   * Player renders markers as <span> elements. We patch them to include
   * data-type attributes so our CSS can style OP vs ED markers differently.
   */
  _patchMarkers() {
    this.plyr.on('loadedmetadata', () => {
      setTimeout(() => {
        const markers = document.querySelectorAll('.plyr__progress__marker');
        const markerTypes =
          (this.episodeLoader && this.episodeLoader._markerTypes) ||
          this._markerTypes;
        if (markerTypes && Object.keys(markerTypes).length > 0) {
          markers.forEach(marker => {
            const label = marker.getAttribute('aria-label') || '';
            for (const [time, type] of Object.entries(markerTypes)) {
              if (label.includes(this._getMarkerLabel(type))) {
                marker.setAttribute('data-type', type);
                break;
              }
            }
          });
        }
      }, 300);
    });
  }

  _getMarkerLabel(type) {
    const labels = {
      opening_start: 'Açılış',
      opening_end: 'Açılış Bitti',
      ending_start: 'Kapanış',
      ending_end: 'Kapanış Bitti',
    };
    return labels[type] || type;
  }

  /** Get the instance for direct API access */
  getPlayer() {
    return this.plyr;
  }

  /**
   * Set up global keyboard shortcuts:
   *   Space       → toggle play/pause
   *   ArrowLeft   → seek back 5 seconds
   *   ArrowRight  → seek forward 5 seconds
   */
  _setupGlobalKeyboard() {
    this._onKeyDown = (e) => {
      // Ignore if user is typing in an input/textarea/etc.
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          this.plyr.togglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          this.plyr.currentTime = Math.max(0, this.plyr.currentTime - 5);
          break;
        case 'ArrowRight':
          e.preventDefault();
          this.plyr.currentTime = Math.min(
            this.plyr.duration || Infinity,
            this.plyr.currentTime + 5
          );
          break;
      }
    };

    document.addEventListener('keydown', this._onKeyDown);
  }

  /** Remove keyboard listeners (cleanup) */
  destroy() {
    if (this._onKeyDown) {
      document.removeEventListener('keydown', this._onKeyDown);
    }
    if (this.plyr) {
      this.plyr.destroy();
    }
  }
}

/**
 * Convenience function to quickly initialize the player.
 * Call this in your page's <script> block after including all JS files.
 */
function initAchylsPlayer(options = {}) {
  return new AchylsPlayer(options);
}
