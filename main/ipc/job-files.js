'use strict';

const { dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { t } = require('../i18n');
const { EXTENSION, MAX_BYTES, readJobDocument } = require('../../shared/job-file');
const { validate: validateCutout } = require('../utils/cutout-validate');

// Saved hole fills are used only if they still pass the checks a fresh
// native result gets: an edited file can't slip in overlapping parts.
function checkedCutouts(entries) {
  return entries.filter(([key, result]) => {
    try {
      validateCutout(JSON.parse(key), result);
      return true;
    } catch {
      return false;
    }
  });
}

// Save and open nesting jobs (.knest); see shared/job-file.js for the format.
function registerJobFilesIpc({ getMainWindow }) {
  const filters = () => [{ name: t('dialog.jobFiles'), extensions: [EXTENSION] }];

  ipcMain.handle('save-job-file', async (_event, { document, defaultName } = {}) => {
    try {
      const json = JSON.stringify(document);
      if (json.length > MAX_BYTES) throw new Error('Job is too large to save');
      const safeName = String(defaultName || 'nesting-job').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120) || 'nesting-job';
      const result = await dialog.showSaveDialog(getMainWindow(), {
        title: t('dialog.saveJob'),
        defaultPath: `${safeName}.${EXTENSION}`,
        filters: filters(),
      });
      if (result.canceled || !result.filePath) return { success: false, canceled: true };
      await fs.promises.writeFile(result.filePath, json, 'utf-8');
      return { success: true, path: result.filePath, name: path.basename(result.filePath) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('open-job-file', async () => {
    try {
      const result = await dialog.showOpenDialog(getMainWindow(), {
        title: t('dialog.openJob'),
        filters: filters(),
        properties: ['openFile'],
      });
      if (result.canceled || !result.filePaths.length) return { success: false, canceled: true };
      const filePath = result.filePaths[0];
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Job file is too large');
      const job = readJobDocument(JSON.parse(await fs.promises.readFile(filePath, 'utf-8')));
      job.cutouts = checkedCutouts(job.cutouts);
      return { success: true, job, name: path.basename(filePath, `.${EXTENSION}`) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
}

module.exports = { registerJobFilesIpc };
