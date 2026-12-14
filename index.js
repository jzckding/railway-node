const http=require('http'),net=require('net'),crypto=require('crypto');
const {WebSocketServer}=require('ws');
const PORT=process.env.PORT||8080;
const UUID=(process.env.UUID||'').replace(/-/g,'').toLowerCase();
function link(host,name){
  const u=process.env.UUID;
  return `vless://${u}@${host}:443?encryption=none&security=tls&type=ws&host=${host}&sni=${host}&path=%2Fws#${encodeURIComponent(name)}`;
}
const server=http.createServer((req,res)=>{
  if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('ok');}
  if(req.url==='/sub/'+(process.env.SUB_KEY||'__none__')){
    const nodes=[];
    if(process.env.NODE_HOST)nodes.push(link(process.env.NODE_HOST,process.env.NODE_NAME||'节点'));
    if(process.env.PEER_HOST)nodes.push(link(process.env.PEER_HOST,process.env.PEER_NAME||'节点2'));
    res.writeHead(200,{'Content-Type':'text/plain'});
    return res.end(Buffer.from(nodes.join('\n')).toString('base64'));
  }
  res.writeHead(404);res.end('not found');
});
const wss=new WebSocketServer({server,path:'/ws'});
wss.on('connection',ws=>{
  ws.once('message',msg=>{
    try{
      const buf=Buffer.from(msg);
      if(buf[0]!==0)throw 0;
      const uuid=buf.subarray(1,17).toString('hex');
      if(uuid!==UUID)return ws.close();
      let i=17; const addon=buf[i++]; i+=addon;
      const cmd=buf[i++]; if(cmd!==1)return ws.close();
      const port=buf.readUInt16BE(i); i+=2;
      const atyp=buf[i++]; let host;
      if(atyp===1){host=[...buf.subarray(i,i+4)].join('.');i+=4;}
      else if(atyp===2){const l=buf[i++];host=buf.subarray(i,i+l).toString();i+=l;}
      else if(atyp===3){const p=[];for(let k=0;k<8;k++)p.push(buf.readUInt16BE(i+k*2).toString(16));host=p.join(':');i+=16;}
      else return ws.close();
      const payload=buf.subarray(i);
      const sock=net.connect(port,host,()=>{
        ws.send(Buffer.from([0,0]));
        if(payload.length)sock.write(payload);
        ws.on('message',d=>sock.write(d));
        sock.on('data',d=>{if(ws.readyState===1)ws.send(d);});
      });
      sock.on('error',()=>ws.close()); sock.on('close',()=>ws.close());
      ws.on('close',()=>sock.destroy()); ws.on('error',()=>sock.destroy());
    }catch(e){ws.close();}
  });
});
server.listen(PORT,()=>console.log('listening',PORT));
