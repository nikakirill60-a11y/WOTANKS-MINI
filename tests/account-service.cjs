const {randomUUID}=require('node:crypto');
// Real bundled AuthClient + browser forms; simulate only the remote API. No emails,
// accounts, tokens or player data from the real Supabase project are used by CI.
function service() {
  const users=new Map(), sessions=new Map(), rows=new Map(), forbidden=[];
  const api={users,rows,forbidden,writes:0,time:'2026-12-01T12:00:00Z',offline:false,failRead:false};
  api.route=async route=>{
    const q=route.request(),u=new URL(q.url()),m=q.method(),body=q.postDataJSON()||{};
    const json=(status,data)=>route.fulfill({status,headers:{'content-type':'application/json','access-control-allow-origin':'*','x-supabase-api-version':'2024-01-01'},body:JSON.stringify(data)});
    if(api.offline)return route.abort('internetdisconnected');
    if(u.origin!=='https://tkkpdtfhcwwondonfjsi.supabase.co'){forbidden.push(u.origin);return route.abort();}
    if(m==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'*'}});
    if(u.pathname==='/functions/v1/city-tanks-register'){
      const {handle,password}=body,email=handle+'@players.citytanks.invalid';if(users.has(email))return json(409,{result:'taken'});
      users.set(email,{id:randomUUID(),email,password});return json(201,{result:'created'});
    }
    if(u.pathname==='/auth/v1/token') {
      const user=users.get(body.email);if(!user||body.password!==user.password)return json(400,{code:'invalid_credentials',msg:'Invalid login credentials'});
      const access=randomUUID();sessions.set(access,user.id);return json(200,{access_token:access,refresh_token:randomUUID(),token_type:'bearer',expires_in:3600,user:{id:user.id,email:user.email}});
    }
    const access=q.headers().authorization?.replace('Bearer ',''),uid=sessions.get(access);
    if(!uid){forbidden.push(u.pathname);return json(401,{});}
    if(u.pathname==='/auth/v1/logout'){sessions.delete(access);return json(200,{});}
    if(u.pathname==='/rest/v1/rpc/city_tanks_referral_collect_v1')return json(200,{invited:0,gold:0,xp:0,revision:rows.get(uid)?.revision||0});
    if(u.pathname==='/rest/v1/rpc/city_tanks_depot_inbox_v1')return json(200,{dispatch:false,items:[]});
    if(u.pathname==='/rest/v1/rpc/city_tanks_clock_v1')return json(200,api.time);
    if(u.pathname!=='/rest/v1/city_tanks_saves_v1'){forbidden.push(u.pathname);return json(404,{});}
    const owner=m==='POST'?body.player_id:u.searchParams.get('player_id')?.slice(3);
    if(uid!==owner){forbidden.push('wrong owner');return json(403,{});}
    const old=rows.get(uid);
    if(m==='GET')return api.failRead?json(503,{}):json(200,old?[old]:[]);
    if(m==='POST'&&old)return json(409,{});
    if(m==='PATCH'&&(!old||u.searchParams.get('revision')!=='eq.'+old.revision))return json(200,[]);
    api.writes++;rows.set(uid,{revision:body.revision,progress:body.progress});return json(200,[{revision:body.revision}]);
  };
  return api;
}
module.exports={service};
