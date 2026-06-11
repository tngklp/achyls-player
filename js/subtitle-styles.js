/**
 * Achyls Fansub — Subtitle Style Customizer
 * 
 * Provides a settings panel for users to customize subtitle appearance:
 * - Font size (small / medium / large / x-large)
 * - Text color (presets + custom picker)
 * - Background opacity (none / low / medium / high)
 * - Text shadow (on/off)
 * - Font family (system / serif / mono)
 * - Bottom offset height (px, slider with snap values)
 * 
 * All preferences are persisted to localStorage and applied as CSS
 * custom properties on the player container.
 */
class SubtitleStyler {
  /**
   * @param {object} player - Player instance
   * @param {string} selector - CSS selector for the player container
   */
  constructor(player, selector = '.achyls-player') {
    this.player = player;
    this.selector = selector;

    // Default styles
    // ─── Default values ───
    // Edit the values below to change the defaults for each setting.
    this.defaults = {
      fontSize: 'medium',        // one of the fontSize option 'value's below
      textColor: '#ffffff',    // hex color string
      bgOpacity: 6,              // index into the bgOpacity array below (5 = '0.65' / Orta)
      textShadow: false,         // true or false
      fontFamily: 'system',      // one of the fontFamily option 'value's below
      bottomOffset: 40,          // one of the bottomOffset array values below
    };

    // Load saved or use defaults
    this.styles = this._load();

    // Available options
    this.options = {
      fontSize: [
        { value: 'small', label: 'Küçük', css: '34px' },
        { value: 'medium', label: 'Orta', css: '40px' },
        { value: 'large', label: 'Büyük', css: '46px' },
        { value: 'xlarge', label: 'Çok Büyük', css: '52px' },
      ],
      textColor: [
        { value: '#ffffff', label: 'Beyaz' },
        { value: '#000000', label: 'Siyah' },
      ],
      // Background opacity snap values — each entry: [value, cssOpacity, label]
      bgOpacity: [
        [0, '0', '0%'],
        [1, '0.1', '10%'],
        [2, '0.2', '20%'],
        [3, '0.3', '30%'],
        [4, '0.4', '40%'],
        [5, '0.5', '50%'],
        [6, '0.6', '60%'],
        [7, '0.7', '70%'],
        [8, '0.8', '80%'],
        [9, '0.9', '90%'],
        [10, '1', '100%'],
      ],
      fontFamily: [
        { value: 'system', label: 'Sistem', css: 'system-ui, sans-serif' },
        { value: 'serif', label: 'Serif', css: 'Georgia, serif' },
        { value: 'mono', label: 'Monospace', css: 'Courier New, monospace' },
      ],
      // Bottom offset snap values (pixels)
      bottomOffset: [4, 8, 12, 16, 20, 24, 28, 32, 40, 48, 56, 64, 80],
    };

    this._buildPanel();
    this._applyStyles();
  }

  /** Load saved styles from localStorage */
  _load() {
    try {
      const saved = localStorage.getItem('achyls-subtitle-styles');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Migrate old bgOpacity string format to new index format
        if (typeof parsed.bgOpacity === 'string') {
          const oldMap = { none: 0, low: 3, medium: 5, high: 7 };
          parsed.bgOpacity = oldMap[parsed.bgOpacity] ?? this.defaults.bgOpacity;
        }
        return { ...this.defaults, ...parsed };
      }
    } catch (e) {
      // ignore
    }
    return { ...this.defaults };
  }

  /** Save current styles to localStorage */
  _save() {
    try {
      localStorage.setItem('achyls-subtitle-styles', JSON.stringify(this.styles));
    } catch (e) {
      // ignore
    }
  }

  /** Build the settings panel DOM */
  _buildPanel() {
    const panel = document.createElement('div');
    panel.className = 'achyls-subtitle-panel hidden';
    panel.innerHTML = `
      <h3>Altyazı Stili</h3>

      <!-- Font Size -->
      <div class="style-row">
        <label>Yazı Boyutu</label>
        <select data-style="fontSize">
          ${this.options.fontSize.map(o =>
            `<option value="${o.value}" ${this.styles.fontSize === o.value ? 'selected' : ''}>${o.label}</option>`
          ).join('')}
        </select>
      </div>

      <!-- Text Color Presets -->
      <div class="style-row">
        <label>Yazı Rengi</label>
        <div class="preset-colors">
          ${this.options.textColor.map(o =>
            `<span class="preset-color ${this.styles.textColor === o.value ? 'active' : ''}"
                   style="background-color: ${o.value}"
                   data-color="${o.value}"
                   title="${o.label}"></span>`
          ).join('')}
          <input type="color" value="${this.styles.textColor}" data-style="textColor"
                 title="Özel renk">
        </div>
      </div>

      <!-- Background Opacity (slider with snap) -->
      <div class="style-row">
        <label>Arkaplan</label>
        <div class="snap-slider-row">
          <input type="range" data-style="bgOpacity"
                 min="0" max="${this.options.bgOpacity.length - 1}" value="${this.styles.bgOpacity}" step="1">
          <span class="snap-slider-value">${this.options.bgOpacity[this.styles.bgOpacity][2]}</span>
        </div>
      </div>

      <!-- Text Shadow -->
      <div class="style-row">
        <label>Yazı Gölgesi</label>
        <label class="switch-label">
          <input type="checkbox" data-style="textShadow" ${this.styles.textShadow ? 'checked' : ''}>
          <span>${this.styles.textShadow ? 'Açık' : 'Kapalı'}</span>
        </label>
      </div>

      <!-- Font Family -->
      <div class="style-row">
        <label>Font</label>
        <select data-style="fontFamily">
          ${this.options.fontFamily.map(o =>
            `<option value="${o.value}" ${this.styles.fontFamily === o.value ? 'selected' : ''}>${o.label}</option>`
          ).join('')}
        </select>
      </div>

      <!-- Bottom Offset (slider with snap) -->
      <div class="style-row">
        <label>Yükseklik</label>
        <div class="snap-slider-row">
          <input type="range" data-style="bottomOffset"
                 min="0" max="${this.options.bottomOffset.length - 1}" value="${this.options.bottomOffset.indexOf(this.styles.bottomOffset)}" step="1">
          <span class="snap-slider-value">${this.styles.bottomOffset}px</span>
        </div>
      </div>

      <button class="style-reset">Varsayılana Dön</button>
    `;

    // Event listeners
    panel.querySelectorAll('[data-style]').forEach(el => {
      const key = el.dataset.style;
      if (el.type === 'checkbox') {
        el.addEventListener('change', () => {
          this.styles[key] = el.checked;
          this._save();
          this._applyStyles();
          // Update label text
          const span = el.parentElement.querySelector('span');
          if (span) span.textContent = el.checked ? 'Açık' : 'Kapalı';
        });
      } else if (el.type === 'color') {
        el.addEventListener('input', () => {
          this.styles[key] = el.value;
          this._save();
          this._applyStyles();
          // Update active preset
          this._updateActivePreset(panel, el.value);
        });
      } else if (el.type === 'range') {
        el.addEventListener('input', () => {
          const idx = parseInt(el.value, 10);
          if (key === 'bottomOffset') {
            const snapValue = this.options.bottomOffset[idx];
            this.styles[key] = snapValue;
            const valueSpan = el.parentElement.querySelector('.snap-slider-value');
            if (valueSpan) valueSpan.textContent = snapValue + 'px';
          } else if (key === 'bgOpacity') {
            this.styles[key] = idx;
            const valueSpan = el.parentElement.querySelector('.snap-slider-value');
            if (valueSpan) valueSpan.textContent = this.options.bgOpacity[idx][2];
          }
          this._save();
          this._applyStyles();
        });
      } else {
        el.addEventListener('change', () => {
          this.styles[key] = el.value;
          this._save();
          this._applyStyles();
        });
      }
    });

    // Preset color clicks
    panel.querySelectorAll('.preset-color').forEach(el => {
      el.addEventListener('click', () => {
        const color = el.dataset.color;
        this.styles.textColor = color;
        this._save();
        this._applyStyles();
        this._updateActivePreset(panel, color);
        // Update color input
        const colorInput = panel.querySelector('input[type="color"]');
        if (colorInput) colorInput.value = color;
      });
    });

    // Reset button
    panel.querySelector('.style-reset').addEventListener('click', () => {
      this.styles = { ...this.defaults };
      this._save();
      this._applyStyles();
      // Rebuild panel to reflect defaults
      panel.remove();
      this._buildPanel();
      this.mount(this._mountTarget);
    });

    this.panel = panel;
  }

  _updateActivePreset(panel, color) {
    panel.querySelectorAll('.preset-color').forEach(el => {
      el.classList.toggle('active', el.dataset.color === color);
    });
  }

  /** Apply current styles as CSS custom properties */
  _applyStyles() {
    const container = document.querySelector(this.selector);
    if (!container) return;

    const fsOpt = this.options.fontSize.find(o => o.value === this.styles.fontSize);
    const bgIdx = this.styles.bgOpacity;
    const bgOpt = this.options.bgOpacity[bgIdx];
    const ffOpt = this.options.fontFamily.find(o => o.value === this.styles.fontFamily);

    const cssSize = fsOpt ? fsOpt.css : '18px';
    const cssBg = bgOpt ? bgOpt[1] : '0.6';
    const cssShadow = this.styles.textShadow
      ? '1px 1px 2px rgba(0,0,0,0.9), -1px -1px 2px rgba(0,0,0,0.9)'
      : 'none';
    const cssFont = ffOpt ? ffOpt.css : 'system-ui, sans-serif';

    container.style.setProperty('--achyls-sub-font-size', cssSize);
    container.style.setProperty('--achyls-sub-color', this.styles.textColor);
    container.style.setProperty('--achyls-sub-bg-opacity', cssBg);
    container.style.setProperty('--achyls-sub-shadow', cssShadow);
    container.style.setProperty('--achyls-sub-font', cssFont);
    container.style.setProperty('--achyls-sub-bottom', this.styles.bottomOffset + 'px');

    this._injectPlyrCaptionStyles(cssSize, this.styles.textColor, cssBg, cssShadow, cssFont, this.styles.bottomOffset);
  }

  /** Inject a <style> tag targeting Plyr's caption DOM elements */
  _injectPlyrCaptionStyles(size, color, bgOpacity, shadow, fontFamily, bottomOffset) {
    const existing = document.getElementById('achyls-cue-styles');
    if (existing) existing.remove();

    const style = document.createElement('style');
    style.id = 'achyls-cue-styles';
    style.textContent = `
      /* Plyr renders captions as DOM elements inside .plyr__captions */
      .plyr__captions {
        bottom: ${bottomOffset || 24}px !important;
      }
      .plyr__captions .plyr__caption {
        font-size: ${size} !important;
        color: ${color} !important;
        background: rgba(0, 0, 0, ${bgOpacity}) !important;
        text-shadow: ${shadow} !important;
        font-family: ${fontFamily} !important;
        line-height: 1.5 !important;
        border-radius: 4px !important;
        padding: 4px 8px !important;
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Mount the panel toggle button and panel into the player container.
   * @param {string|Element} target
   */
  mount(target) {
    this._mountTarget = target;
    if (typeof target === 'string') {
      target = document.querySelector(target);
    }
    if (!target) return;

    // Create a trigger button inside the controls (only once)
    if (!this._triggerBtn) {
      const btn = document.createElement('button');
      btn.className = 'plyr__controls__item plyr__control';
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Altyazı stili');
      btn.setAttribute('data-plyr', 'subtitle-style');
      btn.innerHTML = '<svg viewBox="0 0 18 18"><path d="M5 3h8l1 4H4l1-4zM4 7h10v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7zm1-5a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V4a2 2 0 00-2-2H5z"/></svg>';
      btn.addEventListener('click', () => this.toggle());
      this._triggerBtn = btn;
    }

    // Insert into Plyr's controls
    const controls = target.querySelector('.plyr__controls');
    if (controls) {
      // Remove from previous parent if re-mounting
      if (this._triggerBtn.parentNode) {
        this._triggerBtn.parentNode.removeChild(this._triggerBtn);
      }
      // Use direct-child selector to avoid matching nested elements
      const settingsBtn = controls.querySelector(':scope > [data-plyr="settings"]');
      if (settingsBtn && settingsBtn.parentNode === controls) {
        controls.insertBefore(this._triggerBtn, settingsBtn);
      } else {
        controls.appendChild(this._triggerBtn);
      }
    }

    // Auto-hide subtitle panel when Plyr settings menu opens
    const settingsBtn = this.player.elements?.buttons?.settings;
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => this.hide());
    }
    // Also hide when clicking any settings menu item
    const settingsPopup = this.player.elements?.settings?.popup;
    if (settingsPopup) {
      const observer = new MutationObserver(() => {
        if (!settingsPopup.hidden) {
          this.hide();
        }
      });
      observer.observe(settingsPopup, { attributes: true, attributeFilter: ['hidden'] });
    }

    // Append panel to Plyr's container (works in both normal and fullscreen)
    // Inside fullscreen, Plyr is the video's parent container.
    const plyrContainer = this.player.elements.container;
    if (plyrContainer) {
      if (this.panel.parentNode && this.panel.parentNode !== plyrContainer) {
        this.panel.parentNode.removeChild(this.panel);
      }
      if (!this.panel.parentNode) {
        plyrContainer.appendChild(this.panel);
      }
    } else {
      // Fallback: append to target
      if (this.panel.parentNode && this.panel.parentNode !== target) {
        this.panel.parentNode.removeChild(this.panel);
      }
      if (!this.panel.parentNode) {
        target.appendChild(this.panel);
      }
    }
  }

  /** Toggle the style panel visibility */
  toggle() {
    this.panel.classList.toggle('hidden');
  }

  /** Show the panel */
  show() {
    this.panel.classList.remove('hidden');
  }

  /** Hide the panel */
  hide() {
    this.panel.classList.add('hidden');
  }
}
