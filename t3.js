const fs=require('fs');
const html=fs.readFileSync(process.argv[2],'utf8');
const re=new RegExp('"productId":"(\\d+)","lunchTime":"[^"]*",'+
  '"image":\\{"imgUrl":"([^"]+)"'+'.*?"displayTitle":"((?:[^"\\\\]|\\\\.)*)"'+
  '.*?"minPrice":([\\d.]+),"formattedPrice":"([^"]+)"','g');
let m,out=[],seen=new Set();
while((m=re.exec(html))!==null){
  const [,id,img,tit,p,fmt]=m; if(seen.has(id))continue; seen.add(id);
  out.push({id,preco:parseFloat(p),fmt,tit:decode(tit).slice(0,50)});
  if(out.length>=40)break;
}
function decode(s){try{return JSON.parse('"'+s.replace(/"/g,'\\"')+'"');}catch(e){return s.replace(/\\u([0-9a-fA-F]{4})/g,(_,h)=>String.fromCharCode(parseInt(h,16)));}}
console.log('extraidos:',out.length);
out.slice(0,8).forEach(o=>console.log('  '+o.fmt.padEnd(12)+' '+o.tit));
const precos=out.map(o=>o.preco).filter(n=>isFinite(n)&&n>0);
console.log('\nmenor:',Math.min(...precos).toFixed(2),' maior:',Math.max(...precos).toFixed(2));