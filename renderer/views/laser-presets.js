'use strict';

// Machine and material presets in Settings › Laser, read from the user's
// LaserGRBL material database (main/utils/laser-material-db.js). Picking a
// "cut" preset fills cutting speed, power and passes; an "engrave" preset
// fills engraving speed and power. Values land in the dialog fields and are
// saved with Apply, like any other edit.
(function defineLaserPresets(globalScope) {
  const LIMIT = 60;
  const fold = text => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  function createLaserPresets({ apply }) {
    const t = (...args) => globalScope.NestI18n.t(...args);
    let presets = null;

    const actionLabel = preset => (preset.action === 'cut' ? t('settings.presetCut')
      : preset.action === 'engrave' ? t('settings.presetEngrave') : preset.action);
    const thickness = preset => (preset.thickness && preset.thickness !== '-' ? ` ${preset.thickness}` : '');

    async function load() {
      if (presets) return presets;
      const result = await window.electronAPI?.laserPresets?.().catch(() => null);
      presets = (result?.presets || []).map(preset => ({
        ...preset,
        haystack: fold(`${preset.model} ${preset.material} ${preset.thickness} ${preset.action} ${actionLabel(preset)}`),
      }));
      setHint(presets.length ? t('settings.laserPresetSource', { count: presets.length }) : t('settings.laserPresetMissing'));
      return presets;
    }

    function setHint(text, applied = false) {
      const hint = document.getElementById('laserPresetHint');
      if (!hint) return;
      hint.textContent = text;
      hint.classList.toggle('applied', applied);
    }

    function render(query) {
      const list = document.getElementById('laserPresetList');
      if (!list || !presets) return;
      const words = fold(query).split(/\s+/).filter(Boolean);
      list.replaceChildren();
      if (!words.length) return;
      const matches = presets.filter(preset => words.every(word => preset.haystack.includes(word))).slice(0, LIMIT);
      for (const preset of matches) {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'laser-preset';
        button.setAttribute('role', 'option');
        if (preset.remarks) button.title = preset.remarks;
        const title = document.createElement('span');
        title.textContent = `${preset.model} · ${preset.material}${thickness(preset)}`;
        const detail = document.createElement('small');
        detail.textContent = t('settings.laserPresetDetail', {
          action: actionLabel(preset), power: preset.power, speed: preset.speed, passes: preset.cycles || 1,
        });
        button.append(title, detail);
        button.addEventListener('click', () => choose(preset));
        item.append(button);
        list.append(item);
      }
      if (!matches.length) {
        const empty = document.createElement('li');
        empty.className = 'setting-hint';
        empty.textContent = t('settings.laserPresetNone');
        list.append(empty);
      }
    }

    function choose(preset) {
      if (preset.action === 'cut') {
        apply({ cutSpeed: preset.speed, cutPower: preset.power, laserPasses: preset.cycles || 1 });
      } else if (preset.action === 'engrave') {
        apply({ engraveSpeed: preset.speed, engravePower: preset.power });
      } else {
        return;
      }
      setHint(t(preset.action === 'cut' ? 'settings.laserPresetAppliedCut' : 'settings.laserPresetAppliedEngrave', {
        name: `${preset.model} · ${preset.material}${thickness(preset)}`,
      }), true);
    }

    function bind() {
      const search = document.getElementById('laserPresetSearch');
      if (!search) return;
      search.addEventListener('focus', load, { once: true });
      search.addEventListener('input', async () => {
        await load();
        render(search.value);
      });
      search.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          document.querySelector('#laserPresetList .laser-preset')?.focus();
        }
      });
      document.getElementById('laserPresetList')?.addEventListener('keydown', event => {
        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const buttons = [...document.querySelectorAll('#laserPresetList .laser-preset')];
        const next = buttons.indexOf(document.activeElement) + step;
        (next < 0 ? search : buttons[Math.min(next, buttons.length - 1)])?.focus();
      });
      // The hint names the source as soon as Settings opens on this tab.
      load();
    }

    return { bind };
  }

  globalScope.NestLaserPresets = { createLaserPresets };
})(window);
