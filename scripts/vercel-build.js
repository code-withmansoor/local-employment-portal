const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'public');

fs.cpSync(path.join(root, 'frontend'), output, { recursive: true });
const copyAsset = (source, destination) => {
  const target = path.join(output, destination);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(root, source), target);
};

copyAsset('node_modules/bootstrap/dist/css/bootstrap.min.css', 'vendor/bootstrap/css/bootstrap.min.css');
copyAsset('node_modules/bootstrap/dist/js/bootstrap.bundle.min.js', 'vendor/bootstrap/js/bootstrap.bundle.min.js');
copyAsset('node_modules/bootstrap-icons/font/bootstrap-icons.min.css', 'vendor/icons/bootstrap-icons.min.css');
copyAsset('node_modules/bootstrap-icons/font/fonts/bootstrap-icons.woff2', 'vendor/icons/fonts/bootstrap-icons.woff2');
copyAsset('node_modules/bootstrap-icons/font/fonts/bootstrap-icons.woff', 'vendor/icons/fonts/bootstrap-icons.woff');

console.log('Vercel static assets prepared in public/.');
