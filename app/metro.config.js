const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// باش التطبيق يقرا docs/news.json ديال الـ collector فوقت التطوير
config.watchFolders = [...(config.watchFolders || []), path.resolve(__dirname, '..', 'docs')];

module.exports = config;
