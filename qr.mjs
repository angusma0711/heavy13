// QR Model 2, version 4-L, byte mode and mask 0. Sized for local board URLs.
function multiply(a, b) {
  let value = 0;
  while (b) {
    if (b & 1) value ^= a;
    a = (a << 1) ^ (a & 128 ? 285 : 0);
    b >>= 1;
  }
  return value;
}
function codewords(bytes) {
  const bits = [];
  const append = (value, count) => {
    for (let i = count - 1; i >= 0; i--) bits.push(value >> i & 1);
  };
  append(4,4);
  append(bytes.length,8);
  for (const b of bytes) append(b,8);
  append(0,4);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i,i+8).reduce((a,b) => a*2+b,0));
  for (let i = 0; data.length < 80; i++) data.push(i % 2 ? 17 : 236);
  let polynomial = [1], root = 1;
  for (let i = 0; i < 20; i++) {
    const next = [...polynomial,0];
    polynomial.forEach((p,j) => { next[j+1] ^= multiply(p,root); });
    polynomial = next;
    root = multiply(root,2);
  }
  const remainder = [...data,...Array(20).fill(0)];
  data.forEach((_, i) => {
    const factor = remainder[i];
    polynomial.forEach((p,j) => { remainder[i+j] ^= multiply(p,factor); });
  });
  return [...data,...remainder.slice(80)];
}
export function qrSvg(value) {
  const bytes = new TextEncoder().encode(value);
  if (bytes.length > 78) throw new Error('網址太長，請使用展示連結。');
  const n = 33, grid = Array.from({length:n}, () => Array(n).fill(null));
  const put = (x,y,dark) => { if (x>=0 && x<n && y>=0 && y<n) grid[y][x] = Boolean(dark); };
  for (let i=0;i<n;i++) { put(6,i,i%2===0); put(i,6,i%2===0); }
  for (const [cx,cy] of [[3,3],[29,3],[3,29]]) {
    for (let y=-4;y<=4;y++) for (let x=-4;x<=4;x++) {
      const d = Math.max(Math.abs(x),Math.abs(y));
      put(cx+x,cy+y,d!==2 && d!==4);
    }
  }
  for (let y=-2;y<=2;y++) for (let x=-2;x<=2;x++) put(26+x,26+y,Math.max(Math.abs(x),Math.abs(y))!==1);
  const format = 0x77c4, bit = i => format >> i & 1;
  for (let i=0;i<6;i++) put(8,i,bit(i));
  put(8,7,bit(6)); put(8,8,bit(7)); put(7,8,bit(8));
  for (let i=9;i<15;i++) put(14-i,8,bit(i));
  for (let i=0;i<8;i++) put(n-1-i,8,bit(i));
  for (let i=8;i<15;i++) put(8,n-15+i,bit(i));
  put(8,n-8,true);
  const data = codewords(bytes);
  let i=0, up=true;
  for (let right=n-1;right>0;right-=2) {
    if (right===6) right--;
    for (let row=0;row<n;row++) {
      const y=up ? n-1-row : row;
      for (let x=right;x>=right-1;x--) if (grid[y][x]===null) {
        put(x,y,((data[i>>3] ?? 0) >> (7-i%8) & 1) ^ Number((x+y)%2===0));
        i++;
      }
    }
    up=!up;
  }
  const path = grid.flatMap((row,y)=>row.map((on,x)=>on ? 'M'+(x+4)+' '+(y+4)+'h1v1h-1z' : '')).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 41 41" shape-rendering="crispEdges"><path fill="white" d="M0 0h41v41H0z"/><path d="'+path+'"/></svg>';
}
