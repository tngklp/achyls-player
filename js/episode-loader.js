/**
 * Achyls Player — Episode Data Loader
 */
class EpisodeLoader {
	/**
	 * @param {object} player
	 * @param {string} jsonUrl
	 * @param {object} options
	 * @param {string} options.containerSelector
	 */
	constructor(player, jsonUrl, options = {}) {
		this.player = player;
		this.jsonUrl = jsonUrl;
		this.containerSelector = options.containerSelector || '.achyls-player-container';

		// Derive the base directory from the JSON URL so relative paths in the
		// JSON data (poster, HLS, subtitles) resolve correctly.
		const lastSlash = jsonUrl.lastIndexOf('/');
		this.baseUrl = lastSlash >= 0 ? jsonUrl.slice(0, lastSlash + 1) : '';
	}

	/**
	 * Resolve a path from the JSON against this episode's base URL.
	 * Absolute paths (/…) and full URLs (http…) are returned as-is.
	 * Relative paths are prefixed with baseUrl.
	 */
	_resolvePath(path) {
		if (!path) return path;
		if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('/')) {
			return path;
		}
		return this.baseUrl + path;
	}

	// Build the base content path for auto-generated URLs.
	_resolveContentBase() {
		const { slug, season_number: s, episode_number: ep } = this.data;
		return `/content/${slug}/s${s}/ep${ep}`;
	}

	/**
	 * Auto-generate poster, quality HLS URLs, and subtitle src URLs
	 * from slug, season_number, and episode_number if they are not
	 * already present in the data.
	 */
	_autoGenerateUrls() {
		const base = this._resolveContentBase();
		const { slug, season_number: s, episode_number: ep } = this.data;
		const filePrefix = `${slug}--s${s}-ep${ep}`;

		// Poster
		if (!this.data.poster) {
			this.data.poster = `${base}/${filePrefix}.jpg`;
		}

		// Qualities — convert string array to objects with auto-generated hls_url
		if (this.data.qualities && this.data.qualities.length > 0) {
			this.data.qualities = this.data.qualities.map(q => {
				if (typeof q === 'string') {
					return {
						name: q,
						hls_url: `${base}/hls/${q}.m3u8`
					};
				}
				// Object form — generate hls_url if missing
				if (!q.hls_url) {
					q.hls_url = `${base}/hls/${q.name}.m3u8`;
				}
				return q;
			});
		}

		// Subtitles — auto-generate src if missing
		if (this.data.subtitles && this.data.subtitles.length > 0) {
			this.data.subtitles = this.data.subtitles.map(sub => {
				if (!sub.src) {
					sub.src = `${base}/${filePrefix}.${sub.srclang}.vtt`;
				}
				return sub;
			});
		}
	}

	/**
	 * Fetch episode data and configure the player.
	 * @returns {Promise<object>} The loaded episode data
	 */
	async load() {
		try {
			const response = await fetch(this.jsonUrl);
			if (!response.ok) {
				throw new Error(`HTTP ${response.status}: ${response.statusText}`);
			}
			this.data = await response.json();
			console.log('EpisodeLoader: loaded', this.data.slug);

			this._autoGenerateUrls();

			this._configureSources();
			this._configureSubtitles();
			this._configureMarkers();
			this._showEpisodeInfo();

			return this.data;
		} catch (err) {
			console.error('EpisodeLoader: failed to load episode data', err);
			throw err;
		}
	}

	/**
	 * Configure video sources — use hls.js directly, then wire up
	 * quality menu to hls.js level switching.
	 *
	 * 1. Attach hls.js directly to the <video> element
	 * 2. Use quality.forced + onChange callback for the quality menu
	 * 3. On MANIFEST_PARSED, populate the quality menu from hls.levels
	 */
	_configureSources() {
		if (!this.data.qualities || this.data.qualities.length === 0) return;

		const masterUrl = this._resolvePath(this.data.qualities[0].hls_url)
			.replace(/[\/\\]\d+p\.m3u8$/, '/master.m3u8');

		const videoEl = this.player.media;
		if (!videoEl) {
			console.error('EpisodeLoader: no video element available');
			return;
		}

		// Set poster
		if (this.data.poster) {
			videoEl.poster = this._resolvePath(this.data.poster);
		}

		if (typeof Hls === 'undefined') {
			console.warn('EpisodeLoader: hls.js not found');
			return;
		}

		// Destroy previous instance if any
		if (videoEl.__hlsInstance) {
			videoEl.__hlsInstance.destroy();
		}

		const hls = new Hls({ debug: false, enableWorker: true });
		hls.loadSource(masterUrl);
		hls.attachMedia(videoEl);
		videoEl.__hlsInstance = hls;

		// Remove any <source> elements that might create from source setter
		videoEl.querySelectorAll('source').forEach(s => s.remove());

		hls.on(Hls.Events.MANIFEST_PARSED, () => {
			console.log('EpisodeLoader: HLS manifest parsed —', hls.levels.length, 'levels');

			// Build quality options sorted by height descending
			const levels = hls.levels
				.map((level, i) => ({ idx: i, height: level.height }))
				.sort((a, b) => b.height - a.height);

			const qualities = [-1, ...levels.map(l => l.height)];
			const defaultQ = -1;

			// Wire up quality.forced.onChange to hls.js level switching
			this.player.config.quality.forced = true;
			this.player.config.quality.options = qualities;
			this.player.config.quality.onChange = (input) => {
				if (input === -1) {
					hls.currentLevel = -1;
				} else {
					const match = levels.find(l => l.height === input);
					if (match) hls.currentLevel = match.idx;
				}
			};

			// Populate internal quality options
			this.player.options.quality = [...qualities];

			// Rebuild the quality menu panel
			if (this.player.elements?.settings?.panels?.quality) {
				const panel = this.player.elements.settings.panels.quality;
				const list = panel.querySelector('[role="menu"]');
				if (list) {
					list.innerHTML = '';
					qualities.forEach(q => {
						const item = document.createElement('button');
						item.type = 'button';
						item.className = 'plyr__control';
						item.setAttribute('role', 'menuitemradio');
						item.setAttribute('data-value', String(q));
						item.setAttribute('aria-checked', String(q === defaultQ));
						const label = document.createElement('span');
						label.textContent = q === -1 ? 'Otomatik' : `${q}p`;
						item.appendChild(label);
						item.addEventListener('click', () => {
							this.player.quality = q;
							list.querySelectorAll('[role="menuitemradio"]').forEach(b => {
								b.setAttribute('aria-checked', String(Number(b.getAttribute('data-value')) === q));
							});
							// Update the quality button label text
							this._updateQualityButtonLabel(q);
						});
						list.appendChild(item);
					});
					// Ensure the "Kalite" button in the settings menu is visible.
					if (this.player.elements.settings.buttons.quality) {
						this.player.elements.settings.buttons.quality.hidden = false;
					}
					// Force the quality button text to show "Otomatik"
					this._updateQualityButtonLabel(defaultQ);
				}
			}
		});

		console.log('EpisodeLoader: hls.js attached directly');
	}

	// Configure subtitle tracks — add <track> elements directly to the video
	_configureSubtitles() {
		if (!this.data.subtitles || this.data.subtitles.length === 0) return;

		const videoEl = this.player.media;
		if (!videoEl) return;

		// Remove any existing <track> elements to avoid duplicates
		videoEl.querySelectorAll('track').forEach(t => t.remove());

		// Add new <track> elements directly to the video element
		this.data.subtitles.forEach(sub => {
			const track = document.createElement('track');
			track.kind = 'captions';
			track.label = sub.label;
			track.srclang = sub.srclang;
			track.src = this._resolvePath(sub.src);
			track.default = sub.default || false;
			videoEl.appendChild(track);
		});

		console.log('EpisodeLoader: subtitle tracks added to video element');
	}

	// Configure OP/ED markers on the seek bar
	_configureMarkers() {
		if (!this.data.markers || this.data.markers.length === 0) return;

		const duration = this.data.duration || this.player.duration || 1;

		// Store marker metadata for CSS styling by type (keyed by time string)
		this._markerTypes = {};
		this.data.markers.forEach(m => {
			this._markerTypes[m.time.toFixed(2)] = m.type;
		});

		// Build a lookup for skip segments: opening_start→opening_end, ending_start→ending_end
		this._skipSegments = [];
		for (let i = 0; i < this.data.markers.length; i++) {
			const m = this.data.markers[i];
			if (m.type === 'opening_start') {
				const end = this.data.markers.find(
					mm => mm.type === 'opening_end'
				);
				if (end) this._skipSegments.push({ start: m.time, end: end.time, label: 'Openingi Atla' });
			} else if (m.type === 'ending_start') {
				const end = this.data.markers.find(
					mm => mm.type === 'ending_end'
				);
				if (end) this._skipSegments.push({ start: m.time, end: end.time, label: 'Endingi Atla' });
			}
		}

		/**
		 * Player only reads markers at init time — setting data-plyr-markers
		 * after initialization does nothing.  Instead we manually create
		 * the marker <span> elements inside .plyr__progress once the
		 * player DOM is ready.
		 */
		const tryInject = () => {
			const progress = document.querySelector('.plyr__progress');
			if (!progress) {
				// Progress bar not yet in the DOM — retry on loadedmetadata
				this.player.once('loadedmetadata', tryInject);
				return;
			}

			// Remove any stale markers from a previous load
			progress.querySelectorAll('.plyr__progress__marker').forEach(m => m.remove());

			this.data.markers.forEach(m => {
				const pct = (m.time / duration) * 100;
				const span = document.createElement('span');
				span.className = 'plyr__progress__marker';
				span.style.left = pct + '%';
				span.setAttribute('aria-label', m.label);
				span.setAttribute('data-type', m.type);
				progress.appendChild(span);
			});

			console.log('EpisodeLoader: injected', this.data.markers.length, 'markers');

			// Create the skip button and start monitoring
			this._createSkipButton();
		};

		// If the player is already ready, inject now; otherwise wait
		if (this.player.elements && this.player.elements.progress) {
			tryInject();
		} else {
			this.player.once('ready', tryInject);
		}
	}

	/**
	 * Create the "Openingi Atla" / "Endingi Atla" button and
	 * monitor time updates to show/hide it.
	 */
	_createSkipButton() {
		if (this._skipButton) return;

		// Append inside the player element so the button is part of the
		// fullscreen DOM tree (Fullscreen targets the .plyr element).
		const plyrEl = this.player.elements?.container;
		if (!plyrEl) return;

		const button = document.createElement('button');
		button.className = 'achyls-skip-button hidden';
		button.setAttribute('type', 'button');
		button.textContent = '';
		button.addEventListener('click', () => {
			const ct = this.player.currentTime;
			for (const seg of this._skipSegments) {
				if (ct >= seg.start && ct < seg.end) {
					this.player.currentTime = seg.end;
					button.classList.add('hidden');
					break;
				}
			}
		});
		plyrEl.appendChild(button);
		this._skipButton = button;

		// Monitor playback time to toggle the button
		this._onTimeUpdate = () => {
			const ct = this.player.currentTime;
			let matched = false;
			for (const seg of this._skipSegments) {
				if (ct >= seg.start && ct < seg.end) {
					button.textContent = seg.label;
					button.classList.remove('hidden');
					matched = true;
					break;
				}
			}
			if (!matched) {
				button.classList.add('hidden');
			}
		};
		this.player.on('timeupdate', this._onTimeUpdate);
	}

	/** Display episode info overlay */
	_showEpisodeInfo() {
		const container = document.querySelector(this.containerSelector);
		if (!container) return;

		// Remove existing overlay if any
		const existing = container.querySelector('.achyls-episode-info');
		if (existing) existing.remove();

		const overlay = document.createElement('div');
		overlay.className = 'achyls-episode-info';
		overlay.innerHTML = `
      <p class="series-title">${this._escapeHtml(this.data.series_title)}</p>
      <p class="episode-title">Bölüm ${this.data.episode_number}: ${this._escapeHtml(this.data.episode_title)}</p>
      ${this.data.translator ? `<p class="translator-credit">${this._escapeHtml(this.data.translator)}</p>` : ''}
    `;

		container.appendChild(overlay);

		// Auto-hide after 5 seconds, show on hover
		let hideTimeout;
		const showOverlay = () => {
			overlay.classList.remove('hidden');
			clearTimeout(hideTimeout);
			hideTimeout = setTimeout(() => overlay.classList.add('hidden'), 5000);
		};

		const hideOverlay = () => {
			clearTimeout(hideTimeout);
			hideTimeout = setTimeout(() => overlay.classList.add('hidden'), 5000);
		};

		// Show initially, then auto-hide
		showOverlay();

		// Show on player hover
		container.addEventListener('mousemove', showOverlay);
		container.addEventListener('mouseleave', hideOverlay);

		// Show on pause
		this.player.on('pause', showOverlay);
		this.player.on('play', () => {
			hideTimeout = setTimeout(() => overlay.classList.add('hidden'), 2000);
		});
	}

	/**
	 * Update the quality button's label text in the settings menu.
	 * @param {number} q - Quality value (-1 for Otomatik, or a height)
	 */
	_updateQualityButtonLabel(q) {
		const btn = this.player.elements?.settings?.buttons?.quality;
		if (!btn) return;
		const label = q === -1 ? 'Otomatik' : `${q}p`;
		const valueEl = btn.querySelector('.plyr__menu__value');
		if (valueEl) {
			valueEl.textContent = label;
		} else {
			btn.textContent = label;
		}
	}

	_escapeHtml(text) {
		const div = document.createElement('div');
		div.textContent = text;
		return div.innerHTML;
	}
}
