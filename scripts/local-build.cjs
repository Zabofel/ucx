const fs = require('fs');
const path = require('path');
const ts = require('./typescript-local.cjs');
function build(dir) {
  for (const entry of fs.readdirSync(dir, {withFileTypes:true})) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) build(file);
    else if (file.endsWith('.ts') && !file.endsWith('.test.ts')) {
      const dest = file.replace(/^src[\\/]/, 'out/').replace(/\.ts$/, '.js');
      fs.mkdirSync(path.dirname(dest), {recursive:true});
      const result = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},fileName:file,reportDiagnostics:true});
      if (result.diagnostics?.length) throw Error(ts.formatDiagnosticsWithColorAndContext(result.diagnostics,{getCurrentDirectory:()=>process.cwd(),getCanonicalFileName:f=>f,getNewLine:()=> '\n'}));
      fs.writeFileSync(dest,result.outputText);
    }
  }
}
build('src');
