const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'public');

fs.cpSync(path.join(root, 'frontend'), output, { recursive: true });
fs.cpSync(path.join(root, 'node_modules', 'bootstrap', 'dist'),
  path.join(output, 'vendor', 'bootstrap'), { recursive: true });
fs.cpSync(path.join(root, 'node_modules', 'bootstrap-icons', 'font'),
  path.join(output, 'vendor', 'icons'), { recursive: true });

console.log('Vercel static assets prepared in public/.');
