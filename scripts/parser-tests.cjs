// Offline runner for the parser's existing Jest-style assertions.
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const ts = require('./typescript-local.cjs');
let passed=0, failed=0;
global.test=(name, fn)=> {try {fn();passed++;} catch(e) {failed++; console.error(name, e.stack);}};
global.describe=(name,fn)=>fn();
global.expect=value=>({
  toBe:expected=>assert.equal(value,expected),
  toEqual:expected=>assert.deepEqual(value,expected),
  toHaveLength:expected=>assert.equal(value.length,expected),
  toBeTruthy:()=>assert.ok(value),
  toMatch:expected=>assert.match(value,expected),
  toMatchObject:expected=>partial(value,expected)
});
function partial(value,expected) {
  if(expected && typeof expected==='object') {
    assert.ok(value!=null);
    if(Array.isArray(expected)) assert.equal(value.length,expected.length);
    for(const key of Object.keys(expected)) partial(value[key],expected[key]);
  } else assert.equal(value,expected);
}
for(const file of ['UcParser.test.ts','UcParser.classification.test.ts','lineage2.test.ts']) {
  const src=path.join('src/lib/parser',file);
  const dest=path.join('out/lib/parser',file.replace(/\.ts$/,'.js'));
  fs.writeFileSync(dest,ts.transpileModule(fs.readFileSync(src,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText);
  require(path.resolve(dest));
}
console.log({passed,failed});
process.exitCode=failed?1:0;
