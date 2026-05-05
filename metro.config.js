const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

config.watchFolders = [__dirname];
config.resolver.blockList = [
  /\.local\/state\/workflow-logs\/.*/,
  /\.local\/state\/.*/,
];

config.watcher = config.watcher || {};
config.watcher.additionalExts = config.watcher.additionalExts || [];
config.watcher.healthCheck = { enabled: false };
config.watcher.watchman = config.watcher.watchman || {};

module.exports = config;
