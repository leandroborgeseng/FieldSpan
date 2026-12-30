export default function OfflinePage(){
  return (
    <main style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:24,fontFamily:'system-ui',background:'#f4f7fa',color:'#142e45'}}>
      <div style={{maxWidth:420,textAlign:'center'}}>
        <h1 style={{fontSize:28,marginBottom:8}}>You are offline</h1>
        <p style={{color:'#54687a',lineHeight:1.5}}>FieldSpan will reconnect when your signal returns. Open Timesheets or Safety to review items saved on this device.</p>
      </div>
    </main>
  );
}
