'use strict';

// Embed only the checked-in sample and application assets. Do not include
// files from the user's working directory or a previously exported report.
const path = require('node:path');
const fs = require('node:fs');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
let html = read('index.html').replace('<link rel="stylesheet" href="src/style.css">',
  () => '<style>\n' + read('src/style.css') + '</style>');
for (const name of ['ledger', 'sample', 'app']) {
  const file = 'src/' + name + '.js';
  const js = read(file);
  if (/<\/script/i.test(js)) throw new Error('Unexpected closing tag in ' + file);
  html = html.replace(`<script src="${file}"></script>`, () => '<script>\n' + js + '</script>');
}
if (/src="src\/|href="src\//.test(html)) throw new Error('Unbundled asset');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'Retest_Ledger_Demo.html'), html);
console.log('Built dist/Retest_Ledger_Demo.html');
