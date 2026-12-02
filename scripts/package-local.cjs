const fs = require('fs');
const path = require('path');
const JSZip = require(process.env.UCX_JSZIP || path.join(path.dirname(process.execPath),'../node_modules/jszip'));
const pkg = JSON.parse(fs.readFileSync('package.json','utf8'));
const zip = new JSZip();
function addTree(dir, target, filter=()=>true) {
  for(const e of fs.readdirSync(dir,{withFileTypes:true})) {
    const file=path.join(dir,e.name), dest=target+'/'+e.name;
    if(e.isDirectory()) { if(e.name!=='test') addTree(file,dest,filter); }
    else if(filter(file)) zip.file(dest,fs.readFileSync(file));
  }
}
zip.file('[Content_Types].xml',`<?xml version="1.0" encoding="utf-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="json" ContentType="application/json"/><Default Extension="js" ContentType="application/javascript"/><Default Extension="xml" ContentType="text/xml"/><Default Extension="vsixmanifest" ContentType="text/xml"/><Default Extension="md" ContentType="text/markdown"/><Default Extension="txt" ContentType="text/plain"/><Default Extension="png" ContentType="image/png"/><Default Extension="svg" ContentType="image/svg+xml"/></Types>`);
zip.file('extension.vsixmanifest',`<?xml version="1.0" encoding="utf-8"?><PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011"><Metadata><Identity Language="en-US" Id="${pkg.name}" Version="${pkg.version}" Publisher="${pkg.publisher}"/><DisplayName>${pkg.displayName.replaceAll('&','&amp;')}</DisplayName><Description xml:space="preserve">${pkg.description}</Description><Categories>Programming Languages,Linters,Formatters</Categories><GalleryFlags>Public</GalleryFlags><Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="${pkg.engines.vscode}"/><Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace"/></Properties><License>extension/LICENSE.txt</License><Icon>extension/assets/ucx.png</Icon></Metadata><Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation><Dependencies/><Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/><Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/><Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true"/></Assets></PackageManifest>`);
zip.file('extension/package.json',fs.readFileSync('package.json'));
zip.file('extension/LICENSE.txt',fs.readFileSync('LICENSE'));
zip.file('extension/README.md',fs.readFileSync('docs/README.vsix.md'));
zip.file('extension/CHANGELOG.md',fs.readFileSync('CHANGELOG.md'));
addTree('assets','extension/assets');
addTree('syntaxes','extension/syntaxes');
addTree('out','extension/out',f=>f.endsWith('.js')&&!f.endsWith('.test.js'));
(async()=>{ const dest=path.resolve(`./build/ue-lineagescript-${pkg.version}.vsix`);fs.writeFileSync(dest,await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));console.log(dest); })().catch(e=>{console.error(e);process.exitCode=1;});
