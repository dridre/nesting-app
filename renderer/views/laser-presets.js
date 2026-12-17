'use strict';

// Machine and material presets in Settings › Laser, read from the user's
// LaserGRBL material database (main/utils/laser-material-db.js). Search the
// machine, then pick the material; each matching preset is a button. A "cut"
// preset fills cutting speed, power and passes; an "engrave" preset fills
// engraving speed and power. Values land in the dialog fields and are saved
// with Apply, like any other edit. The last machine is remembered.
(function defineLaserPresets(globalScope) {
  const MACHINE_KEY = 'nest.laserMachine';
  const byText = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

  function createLaserPresets({ apply }) {
    const t = (...args) => globalScope.NestI18n.t(...args);
    const machineSelect = document.getElementById('laserPresetMachine');
    const materialSelect = document.getElementById('laserPresetMaterial');
    const list = document.getElementById('laserPresetList');
    let presets = [];
    let machines = [];
    let machine = '';
    // The preset picked last; only that one is marked.
    let selected = null;

    const actionLabel = preset => (preset.action === 'cut' ? t('settings.presetCut')
      : preset.action === 'engrave' ? t('settings.presetEngrave') : preset.action);
    const thickness = preset => (preset.thickness && preset.thickness !== '-' ? preset.thickness : '');

    function setHint(text, applied = false) {
      const hint = document.getElementById('laserPresetHint');
      if (!hint) return;
      hint.textContent = text;
      hint.classList.toggle('applied', applied);
    }

    function fillSelect(select, values, placeholder) {
      const first = new Option(placeholder, '');
      first.disabled = true;
      select.replaceChildren(first, ...values.map(value => new Option(value, value)));
      select.value = '';
      select.disabled = !values.length;
    }

    function showMaterials() {
      const materials = [...new Set(presets.filter(p => p.model === machine).map(p => p.material))].sort(byText);
      fillSelect(materialSelect, materials, t('settings.laserChooseMaterial'));
      list.replaceChildren();
    }

    function showPresets() {
      const matches = presets
        .filter(p => p.model === machine && p.material === materialSelect.value)
        .sort((a, b) => byText(a.action, b.action) || byText(thickness(a), thickness(b)));
      list.replaceChildren(...matches.map(preset => {
        const item = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'laser-preset';
        button.classList.toggle('is-selected', selected === preset);
        button.setAttribute('aria-pressed', String(selected === preset));
        if (preset.remarks) button.title = preset.remarks;
        const title = document.createElement('span');
        title.textContent = [actionLabel(preset), thickness(preset)].filter(Boolean).join(' · ');
        const detail = document.createElement('small');
        detail.textContent = t('settings.laserPresetValues', { power: preset.power, speed: preset.speed, passes: preset.cycles || 1 });
        button.append(title, detail);
        button.addEventListener('click', () => choose(preset));
        item.append(button);
        return item;
      }));
    }

    function choose(preset) {
      if (preset.action === 'cut') {
        apply({ cutSpeed: preset.speed, cutPower: preset.power, laserPasses: preset.cycles || 1 });
      } else if (preset.action === 'engrave') {
        // LaserGRBL's engrave presets are meant for pictures, so they set both.
        apply({ engraveSpeed: preset.speed, engravePower: preset.power, imageSpeed: preset.speed, imagePower: preset.power });
      } else {
        return;
      }
      selected = preset;
      showPresets();
      setHint(t(preset.action === 'cut' ? 'settings.laserPresetAppliedCut' : 'settings.laserPresetAppliedEngrave', {
        speed: preset.speed, power: preset.power, passes: preset.cycles || 1,
      }), true);
    }

    async function bind() {
      if (!machineSelect || !materialSelect || !list) return;
      // Free text with a datalist: the materials follow once the text names a machine.
      machineSelect.addEventListener('input', () => {
        const typed = machineSelect.value.trim().toLowerCase();
        const match = machines.find(name => name.toLowerCase() === typed) || '';
        if (match === machine) return;
        machine = match;
        if (match) localStorage.setItem(MACHINE_KEY, match);
        showMaterials();
      });
      machineSelect.addEventListener('focus', () => machineSelect.select());
      materialSelect.addEventListener('change', showPresets);
      const result = await window.electronAPI?.laserPresets?.().catch(() => null);
      presets = result?.presets || [];
      machines = [...new Set(presets.map(p => p.model))].sort(byText);
      document.getElementById('laserPresetMachines')?.replaceChildren(...machines.map(name => new Option(name)));
      machineSelect.disabled = !machines.length;
      fillSelect(materialSelect, [], t('settings.laserChooseMaterial'));
      setHint(presets.length ? t('settings.laserPresetSource', { count: presets.length }) : t('settings.laserPresetMissing'));
      const saved = localStorage.getItem(MACHINE_KEY);
      if (saved && machines.includes(saved)) {
        machineSelect.value = saved;
        machine = saved;
        showMaterials();
      }
    }

    return { bind };
  }

  globalScope.NestLaserPresets = { createLaserPresets };
})(window);
