const fs = require('fs');
const path = require('path');
if (process.env.UCX_TYPESCRIPT) module.exports = require(process.env.UCX_TYPESCRIPT);
else {
  try { module.exports = require('typescript'); }
  catch {
    const roots = [path.join(process.env.LOCALAPPDATA || '', 'Programs/Microsoft VS Code'),path.join(require('os').homedir(),'AppData/Local/Programs/Microsoft VS Code')].filter(p=>fs.existsSync(p));
    const candidates = roots.flatMap(root=>[root, ...fs.readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>path.join(root,e.name))]);
    const file = candidates.map(p=>path.join(p,'resources/app/extensions/node_modules/typescript/lib/typescript.js')).find(p=>fs.existsSync(p));
    if (!file) throw Error('Install TypeScript or set UCX_TYPESCRIPT to typescript.js');
    module.exports = require(file);
  }
}
