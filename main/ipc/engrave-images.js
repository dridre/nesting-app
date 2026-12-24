'use strict';

const { dialog, ipcMain, Menu, nativeImage } = require('electron');
const path = require('path');
const { t } = require('../i18n');

const PREVIEW_PX = 256;

// The picture chosen for a part (files-pane image button): where it is, its
// size, and a small PNG for the on-screen previews. G-code export reads the
// file again at full size (export-dxf.js).
function describeImage(file) {
  const image = nativeImage.createFromPath(file);
  if (image.isEmpty()) return { error: t('images.unreadable', { name: path.basename(file) }) };
  const { width, height } = image.getSize();
  const scale = Math.min(1, PREVIEW_PX / Math.max(width, height));
  const preview = image.resize({
    width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality: 'good',
  }).toDataURL();
  return { image: { path: file, name: path.basename(file), width, height, preview } };
}

// A line to engrave: a solid black picture, sized on the part in the
// placement screen. Its pixels are made at export (export-dxf.js), no file;
// the preview is burnt-wood brown, to show on dark and light themes alike.
function lineImage() {
  const preview = nativeImage.createFromBitmap(Buffer.alloc(4 * 4 * 4).map((byte, i) => [0x2b, 0x5a, 0x8a, 255][i % 4]), { width: 4, height: 4 }).toDataURL();
  return { image: { line: true, name: t('images.lineName'), width: 100, height: 2, preview } };
}

function registerEngraveImagesIpc({ getMainWindow }) {
  // The button adds a picture or a line; each one the part has can be
  // placed again or removed, and all of them copied to identical parts.
  ipcMain.handle('choose-engrave-image', async (_event, { images = [], identical = 0, x = 0, y = 0 } = {}) => {
    const names = (Array.isArray(images) ? images : []).slice(0, 50).map(name => String(name || '').slice(0, 80));
    const action = await new Promise(resolve => {
      let chosen = null;
      const pick = value => () => { chosen = value; resolve(value); };
      Menu.buildFromTemplate([
        { label: t('images.picture'), click: pick({ add: 'picture' }) },
        { label: t('images.line'), click: pick({ add: 'line' }) },
        ...(names.length ? [{ type: 'separator' }] : []),
        // Each picture or line: place it again or remove it.
        ...names.map((name, index) => ({
          label: `${index + 1}. ${name}`,
          submenu: [
            { label: t('images.place'), click: pick({ place: index }) },
            { label: t('images.remove'), click: pick({ remove: index }) },
          ],
        })),
        ...(names.length && identical > 0 ? [{ type: 'separator' }, { label: t('images.copyToSame', { count: Math.trunc(identical) }), click: pick({ copy: true }) }] : []),
        ...(names.length > 1 ? [{ label: t('images.removeAll'), click: pick({ removeAll: true }) }] : []),
      ]).popup({
        window: getMainWindow(),
        x: Math.round(Number(x) || 0),
        y: Math.round(Number(y) || 0),
        callback: () => setTimeout(() => resolve(chosen), 100),
      });
    });
    if (!action) return null;
    if (action.add === 'line') return lineImage();
    if (action.add !== 'picture') return action;
    const result = await dialog.showOpenDialog(getMainWindow(), {
      title: t('images.choose'),
      properties: ['openFile'],
      filters: [{ name: t('images.filter'), extensions: ['png', 'jpg', 'jpeg'] }],
    });
    if (result.canceled || !result.filePaths?.[0]) return null;
    return describeImage(result.filePaths[0]);
  });
}

module.exports = { registerEngraveImagesIpc };
