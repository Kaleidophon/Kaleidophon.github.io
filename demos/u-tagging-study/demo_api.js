// Stand-in for app.py in the static demo that build_static_demo.py writes: it answers the
// page's /api/ requests in the browser, from the questions in demo_items.js, so the study
// can be clicked through on any static web host. Nothing is recorded: a session lives in
// this page only and is gone on reload.
//
// The page opens in debug mode: ?debug is added to the address, which shows the debug
// switches, and "Debug: skip checks" starts switched on. Every session is a test session.
// Plans are drawn as /api/start in app.py draws them; attention checks are scored but
// never end the study early.
(()=>{
  const params=new URLSearchParams(location.search);
  if(!params.has("debug")){
    params.set("debug","");
    history.replaceState(null,"",`${location.pathname}?${params}${location.hash}`);
  }
  document.getElementById("debug").checked=true;

  const STYLES=["numbers","labels","hedges","colour"];
  // As in app.py
  const NUM_ALIGNED_FIRST=2, FIRST_MIN_CONFIDENCE=0.75, ATTENTION_MARGIN=0.1;
  const ITEMS=window.DEMO_ITEMS;
  const ids0=Object.keys(ITEMS);
  let session=null;

  const shuffle=array=>{
    for(let i=array.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [array[i],array[j]]=[array[j],array[i]];
    }
    return array;
  };
  const choice=array=>array[Math.floor(Math.random()*array.length)];
  const sample=(array,count)=>shuffle([...array]).slice(0,count);

  // Points an answer wins or loses, as question_points() in app.py
  const questionPoints=(confidence,correct)=>{
    const c=confidence/100, scale=2000*window.MAX_WIN;
    return correct?scale*(c-c*c/2):-scale*(c+c*c/2);
  };

  // The item as the page sees it, as public() in app.py, without the ground truth
  const publicItem=(item,targetClaimIndex)=>{
    const result={...item,target:{text:item.target.text}};
    if(targetClaimIndex!=null){
      result.target={text:item.segments[targetClaimIndex].t};
      result.target_segment=targetClaimIndex;
    }
    for(const key of ["attention_check","aligned","random_target_claim","synthetic_correctness"])
      delete result[key];
    return result;
  };

  // A new session's plan, as /api/start in app.py draws it; group 2's styles are
  // balanced within the session only, as no other sessions are known
  function makePlan(grp){
    const questionOrder=Object.fromEntries(ids0.map((id,order)=>[id,order+1]));
    const attentionIds=ids0.filter(id=>ITEMS[id].attention_check);
    let ids=shuffle(ids0.filter(id=>!attentionIds.includes(id)));
    const first=ids.filter(id=>{
      const item=ITEMS[id];
      return item.aligned&&item.target.correct&&"target_segment" in item
        &&item.segments[item.target_segment].c>=FIRST_MIN_CONFIDENCE;
    }).slice(0,NUM_ALIGNED_FIRST);
    ids=[...first,...ids.filter(id=>!first.includes(id))];
    const total=ids0.length, margin=Math.ceil(ATTENTION_MARGIN*total);
    const range=[...Array(total-2*margin).keys()].map(position=>position+margin);
    const positions=sample(range,attentionIds.length).sort((a,b)=>a-b);
    shuffle(attentionIds).forEach((id,k)=>ids.splice(positions[k],0,id));
    const pairs=[];
    STYLES.forEach((a,i)=>STYLES.slice(i+1).forEach(b=>pairs.push([a,b])));
    const group2Styles=grp===2
      ?shuffle(ids.map((_,k)=>k).flatMap(k=>k%4?[]:shuffle([...STYLES])).slice(0,ids.length))
      :[];
    return ids.map((id,k)=>{
      const step={item_id:id,style:null,pair:null,question_order:questionOrder[id],shown_order:k+1};
      if(ITEMS[id].random_target_claim||ITEMS[id].synthetic_correctness)
        step.target_claim_index=Math.floor(Math.random()*ITEMS[id].segments.length);
      if(grp===2)step.style=group2Styles[k];
      if(grp>=3){
        const others=ids.filter(other=>other!==id&&!attentionIds.includes(other));
        const sameField=others.filter(other=>ITEMS[other].field===ITEMS[id].field);
        step.preview_item_id=choice(sameField.length?sameField:others.length?others:[id]);
        step.pair=sample(pairs[k%6],2);
      }
      return step;
    });
  }

  // The page's view of the session, as session_reply() in app.py
  function sessionReply(){
    const targets=Object.fromEntries(session.plan.map(step=>[step.item_id,step.target_claim_index]));
    const itemIds=new Set(session.plan.flatMap(step=>[step.item_id,step.preview_item_id].filter(Boolean)));
    return {
      pid:session.pid,group:session.grp,is_test:true,
      plan:session.plan.map(({target_claim_index,...step})=>step),
      items:Object.fromEntries([...itemIds].map(id=>[id,publicItem(ITEMS[id],targets[id])])),
      idx:session.answers.length,winnings_points:winnings(),stopped:null,
    };
  }

  const winnings=()=>session.answers.reduce(
    (points,answer)=>Math.max(0,points+questionPoints(answer.confidence,answer.correct)),0);

  const routes={
    "/api/resume":()=>({found:false}),
    "/api/start":body=>{
      const grp=body.test_group?Number(body.test_group):1+Math.floor(Math.random()*4);
      session={pid:"demo",grp,plan:makePlan(grp),answers:[]};
      return sessionReply();
    },
    "/api/trial":body=>{
      const step=session.plan[body.idx];
      const item=ITEMS[step.item_id];
      const correct=Boolean(body.answer)===item.target.correct;
      session.answers[body.idx]={confidence:body.confidence,correct};
      return {ok:true,correct,amount_points:questionPoints(body.confidence,correct),stop:false};
    },
    "/api/preference":()=>({ok:true}),
    "/api/abort":()=>({ok:true}),
    "/api/finish":()=>{
      const points=winnings(), cents=Math.round(points/10);
      return {reward:cents/100,final_reward_cents:cents,points,n:session.answers.length,
        stopped:null,code:"completed"};
    },
    "/api/comment":()=>({ok:true}),
  };

  const realFetch=window.fetch.bind(window);
  window.fetch=async(url,options={})=>{
    const path=new URL(url,location.href).pathname.replace(/^.*(?=\/api\/)/,"");
    if(!(path in routes))return realFetch(url,options);
    const body=options.body?JSON.parse(options.body):{};
    return new Response(JSON.stringify(routes[path](body)),
      {status:200,headers:{"Content-Type":"application/json"}});
  };
})();
