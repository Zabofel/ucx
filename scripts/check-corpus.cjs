const fs = require('fs');
const path = require('path');
const {ucParseText} = require('../out/lib/parser/ucParse');
const root = process.argv[2] || 'J:/Client/Interface';
const stats = {files:0,failed:0,errors:0,crashes:0,messages:{},examples:[]};
const cache = new Map();
const crypto = require('crypto');
function scan(dir) {
  for(const e of fs.readdirSync(dir,{withFileTypes:true})) {
    const file = path.join(dir,e.name);
    if(e.isDirectory()) scan(file);
    else if(/\.uc$/i.test(file)) {
      stats.files++;
      if(stats.files % 500 === 0) console.log('Checked',stats.files,'files');
      const buf=fs.readFileSync(file);
      const text=buf[0]===255 && buf[1]===254 ? buf.toString('utf16le') : buf.toString('utf8');
      try {
        const hash=crypto.createHash('sha256').update(buf).digest('hex');
        let errors=cache.get(hash);
        if(!errors) { errors=ucParseText(text).errors.map(e=>({message:e.message,token:{line:e.token.line,text:e.token.text}})); cache.set(hash,errors); }
        const ast={errors};
        if(ast.errors.length) stats.failed++;
        for(const err of ast.errors) {
          stats.errors++;
          stats.messages[err.message]=(stats.messages[err.message]||0)+1;
          if(stats.examples.filter(x=>x.message===err.message).length<8) stats.examples.push({file,line:err.token.line+1,token:err.token.text,message:err.message,source:text.split(/\r?\n/)[err.token.line]});
        }
      } catch(e) {stats.crashes++; if(stats.examples.filter(x=>x.crash).length<10) stats.examples.push({file,crash:e.stack});}
    }
  }
}
scan(root);
fs.writeFileSync(process.argv[3] || 'corpus-report.json',JSON.stringify(stats,null,2));
console.log(JSON.stringify({...stats,examples:stats.examples.slice(0,25)},null,2));
