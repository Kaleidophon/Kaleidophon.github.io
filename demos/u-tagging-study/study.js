const $=s=>document.querySelector(s), A=$("#app"), api=(p,b)=>fetch(API_BASE+p,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(b)}).then(async r=>{const text=await r.text();let data;try{data=JSON.parse(text)}catch{throw new Error(`the server answered ${r.status} ${r.statusText} with a page instead of data (see its error log)`)}if(!r.ok)throw new Error(data.error||`Request failed (${r.status})`);return data});
let S={}, pid, grp, plan, items, idx=0, isTest=false, participantIntake={};
// Debug: on a local server, or with ?debug in the address, a switch in the corner lets
// every page be left without its answers: each Continue button is enabled, and what is
// missing is filled in when it is pressed. A session started so is a test session, which
// the server keeps out of the assignment counts and the export, and which it only allows
// on a local server started with ALLOW_TEST_GROUP_OVERRIDE=1. Beside it, a menu sets the group
// a new session is started in, as a test session too; it starts on ?test_group if given.
// The switch is read whenever it matters, so that a tick the browser keeps over a reload
// counts as well; ticked on a question, it also shows the question's Continue button
const DEBUG_ALLOWED=["localhost","127.0.0.1","[::1]"].includes(location.hostname)||new URLSearchParams(location.search).has("debug");
const debugOn=()=>DEBUG_ALLOWED&&$("#debug").checked;
// In debug mode a question's Continue button shows from the start, so that it can be left
// unanswered; its other parts, and those of the onboarding's example, still show one after
// another as they are answered
const showDebugContinue=()=>{
  if(debugOn()&&$("#nx-part"))$("#nx-part").hidden=false;
};
// The blocks of an onboarding page (data-step) one at a time: the first shows, and the
// step's Continue button under the latest shown brings the next, moving down with them;
// the page's own buttons are the last block; in debug mode as well, which only skips checks
function stepThrough(){
  const steps=[...A.querySelectorAll("[data-step]")];
  if(steps.length<2)return;
  steps.slice(1).forEach(step=>step.hidden=true);
  const next=document.createElement("template");
  next.innerHTML=view("step-next");
  const row=next.content.firstElementChild;
  let shown=0;
  steps[0].after(row);
  row.querySelector("button").onclick=()=>{
    shown++;
    steps[shown].hidden=false;
    if(shown===steps.length-1)row.remove();
    else steps[shown].after(row);
    steps[shown].scrollIntoView({behavior:"smooth",block:"nearest"});
  };
}
if(DEBUG_ALLOWED){
  $("#debug-toggle").hidden=false;
  $("#debug").onchange=showDebugContinue;
  $("#debug-group").value=new URLSearchParams(location.search).get("test_group")||"";
  // Straight to the first question of a new test session, past consent, About you and the
  // onboarding; About you answers not given yet are placeholders the server accepts
  $("#debug-jump").onclick=async()=>{
    participantIntake={
      age_group:"26-34",gender:"Prefer not to say",country:"Netherlands",edu:"Master",
      ai:"Weekly",ai_attitude:"Neutral",ai_trust:"Moderately",
      ...participantIntake,consent_publication:true,consent_sharing:true,
    };
    $("#debug-jump").disabled=true;
    try{
      await startSession(true);
      next();
    }catch(error){
      alert(`Debug jump failed: ${error.message} (the server must be started with ALLOW_TEST_GROUP_OVERRIDE=1 and opened on this machine)`);
    }
    $("#debug-jump").disabled=false;
  };
}
// Copying the question, the AI's answer and the judgment line (.no-copy): copy, cut,
// right-click and drag on them are blocked, unless the debug switch "Allow copying" is on,
// and each blocked attempt is counted for the trial, sent with it as copy_attempts. A copy
// counts when the selection or the event's target touches .no-copy text
const copyAllowed=()=>DEBUG_ALLOWED&&$("#debug-copy").checked;
const syncCopy=()=>document.body.classList.toggle("allow-copy",copyAllowed());
if(DEBUG_ALLOWED){
  $("#debug-copy").onchange=syncCopy;
  // A tick the browser keeps over a reload
  addEventListener("pageshow",syncCopy);
  syncCopy();
}
["copy","cut","contextmenu","dragstart"].forEach(type=>document.addEventListener(type,event=>{
  if(copyAllowed())return;
  const selection=getSelection();
  const touches=(event.target.closest&&event.target.closest(".no-copy"))
    ||[...document.querySelectorAll(".no-copy")].some(element=>
      selection.rangeCount&&selection.getRangeAt(0).intersectsNode(element));
  if(!touches)return;
  event.preventDefault();
  S.copyAttempts=(S.copyAttempts||0)+1;
}));
// Leaving the page while a question is open: each time the tab is hidden or the window
// loses focus counts as one switch for the trial, and the time until the page is back
// is summed, sent with the trial as tab_switches and away_ms. A browser alert also takes
// the focus, and counts as a switch
let awaySince=null;
const leavePage=()=>{
  if(awaySince!==null)return;
  awaySince=performance.now();
  S.tabSwitches=(S.tabSwitches||0)+1;
};
const returnToPage=()=>{
  if(awaySince===null)return;
  S.awayMs=(S.awayMs||0)+performance.now()-awaySince;
  awaySince=null;
};
document.addEventListener("visibilitychange",()=>document.hidden?leavePage():returnToPage());
addEventListener("blur",leavePage);
addEventListener("focus",returnToPage);
const esc=s=>s.replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));
// LaTeX in questions and answers, \[ display \] and \( inline \), typeset by KaTeX
// (index.html loads it); its source shown as written when KaTeX did not load or cannot
// parse it
const MATH=/\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;
const tex=(display,inline)=>typeof katex==="undefined"
  ?esc(display??inline)
  :katex.renderToString(display??inline,{displayMode:display!==undefined,throwOnError:false});
// Markdown's **bold**, *italic* and `code` in text already escaped
const inlineMarkdown=html=>html
  .replace(/\*\*([^*\n]+?)\*\*/g,"<strong>$1</strong>")
  .replace(/(^|[^\w*])\*([^*\s][^*\n]*?)\*(?![\w*])/g,"$1<em>$2</em>")
  .replace(/`([^`\n]+)`/g,"<code>$1</code>");
// Text from the question bank as HTML: escaped, its markdown and its LaTeX rendered
const md=text=>text.split(MATH).map((part,i)=>{
  if(i%3===0)return inlineMarkdown(esc(part));
  if(i%3===1)return part===undefined?"":tex(part,undefined);
  return part===undefined?"":tex(undefined,part);
}).join("");
// An item's segments with every formula whole: a \[ or \( a segment leaves open, as the
// answers split into claims have before a formula that is a claim, moves with the rest of
// that segment into the next, the plain text (t) first, then the hedged one (h). In the
// plain text it goes to the start; in the hedged one, where a hedge may come first ("It is
// an established fact that \int…\]"), just before the formula as the plain text has it,
// or to the start when that is not found. A next segment without hedged text takes its
// plain text as such
function wholeFormulas(item){
  ["t","h"].forEach(key=>item.segments.forEach((segment,i)=>{
    const next=item.segments[i+1], text=segment[key];
    if(!next||text===undefined)return;
    const open=Math.max(text.lastIndexOf("\\["),text.lastIndexOf("\\("));
    const close=Math.max(text.lastIndexOf("\\]"),text.lastIndexOf("\\)"));
    if(open<0||open<close)return;
    const opening=text.slice(open), rest=next[key]??next.t;
    segment[key]=text.slice(0,open).trimEnd();
    const formula=key==="h"?next.t.match(/^\\[[(]([\s\S]*?)\\[\])]/)?.[1].trim():undefined;
    const at=formula?rest.indexOf(formula):-1;
    next[key]=at>0?rest.slice(0,at)+opening+rest.slice(at):opening+rest;
  }));
}
// The markup of a template of index.html, <template id="tpl-<name>">, with its {{slots}}
// filled. A value goes in as HTML, so text from the question bank is escaped first; a slot
// the template has but the call does not fill is an error, so that a renamed slot shows
const view=(name,slots={})=>{
  const template=document.getElementById("tpl-"+name);
  if(!template)throw new Error(`index.html has no template "tpl-${name}"`);
  return template.innerHTML.trim().replace(/\{\{(\w+)\}\}/g,(_,key)=>{
    if(!(key in slots))throw new Error(`template "tpl-${name}" needs a value for {{${key}}}`);
    return slots[key];
  });
};
const cert=c=>c>=THRESHOLD;
// The labels style: a seven-point scale over confidence, each label a seventh of [0, 1]
const LIKERT=["very uncertain","uncertain","somewhat uncertain","even","somewhat certain","certain","very certain"];
const likert=c=>LIKERT[Math.min(LIKERT.length-1,Math.floor(c*LIKERT.length))];
// The answer styles' names and descriptions, as index.html's tpl-styles gives them, in
// its order
const styleNames={}, styleDescriptions={};
document.getElementById("tpl-styles").content.querySelectorAll("[data-style]").forEach(style=>{
  styleNames[style.dataset.style]=style.dataset.name;
  styleDescriptions[style.dataset.style]=style.innerHTML.trim();
});
// A sentence as its words, and its closing punctuation apart from them
const splitEnd=text=>{const m=text.match(/^(.*?)([.!?]?)$/s);return [m[1],m[2]]};
// The hedged sentence with the words it adds to the plain one in italics, found by the
// longest common subsequence of their words, compared without case and punctuation
function markAdded(plain,hedged){
  // Each formula stands in as one word, ⟦formula<k>⟧, put back typeset at the end; the
  // same formula spaced differently in the two is the same word
  const formulas=[], spaceless=[];
  const hold=text=>text.replace(MATH,whole=>{
    let k=spaceless.indexOf(whole.replace(/\s+/g,""));
    if(k<0){k=formulas.length;formulas.push(whole);spaceless.push(whole.replace(/\s+/g,""))}
    return `⟦formula${k}⟧`;
  });
  plain=hold(plain); hedged=hold(hedged);
  const key=word=>word.toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
  const a=plain.split(/\s+/).map(key), b=hedged.split(/\s+/);
  const bk=b.map(key);
  const lcs=Array.from({length:a.length+1},()=>new Array(b.length+1).fill(0));
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)
    lcs[i][j]=a[i]===bk[j]?lcs[i+1][j+1]+1:Math.max(lcs[i+1][j],lcs[i][j+1]);
  const added=new Array(b.length).fill(true);
  for(let i=0,j=0;i<a.length&&j<b.length;){
    if(a[i]===bk[j]){added[j]=false;i++;j++}
    else if(lcs[i+1][j]>=lcs[i][j+1])i++;
    else j++;
  }
  // Runs of added words in one italic span, so the space between them is italic too
  const out=[];
  b.forEach((word,j)=>{
    const text=esc(word);
    if(added[j]&&j>0&&added[j-1])out[out.length-1]=out[out.length-1].replace(/<\/i>$/,` ${text}</i>`);
    else out.push(added[j]?`<i>${text}</i>`:text);
  });
  return inlineMarkdown(out.join(" ")).replace(/⟦formula(\d+)⟧/g,(_,k)=>md(formulas[+k]));
}
// An example answer of index.html, tpl-<name>, as a question bank item: a sentence without
// a confidence is no claim. Its belief state summary (data-summary) is group 4's note, and a
// claim's passage of it (data-passage) the span marked there, found by its text; a passage
// not in the summary is an error, so that an edit to one shows in the other. The practice
// example also names the claim asked about (data-claim), whether it is right
// (data-correct="1") or wrong ("0"), and the sentence it comes from (data-target), as
// target_segment
function readExample(name){
  const template=document.getElementById("tpl-"+name).content;
  const claim=template.querySelector("[data-claim]");
  const summary=template.querySelector("[data-summary]")?.textContent.trim();
  const segments=[...template.querySelectorAll("[data-segment]")];
  const targetSegment=segments.findIndex(segment=>"target" in segment.dataset);
  const spans=passage=>{
    if(passage===undefined)return [];
    const start=summary?summary.indexOf(passage):-1;
    if(start<0)throw new Error(`tpl-${name}: passage "${passage}" is not in its summary`);
    return [[start,start+passage.length]];
  };
  return {
    question:template.querySelector("[data-question]").textContent.trim(),
    ...(summary?{summary}:{}),
    segments:segments.map(segment=>({
      t:segment.textContent.trim(),
      ...("confidence" in segment.dataset?{
        c:+segment.dataset.confidence,h:segment.dataset.hedged,
        s:segment.dataset.passage??segment.dataset.note,spans:spans(segment.dataset.passage),
      }:{}),
    })),
    ...(claim?{target:{text:claim.textContent.trim()},correct:claim.dataset.correct==="1"}:{}),
    ...(targetSegment>=0?{target_segment:targetSegment}:{}),
  };
}
const styleExample=readExample("style-example");
// Render one answer in a given style (null = plain). interactive enables hover tooltips.
// In a style, every claim is tinted as a span, up to its closing punctuation; what the
// style adds after it, a score or a label, stays outside the span. Plain, no claim is
// tinted. With markTarget, the claim asked about
// (item.target_segment) is underlined with what the style adds to it, a decoration no
// style uses
function render(item,style,interactive,markTarget=false){
  return item.segments.map((g,i)=>{
    // A sentence that is no claim, as the style example may have, shown plain
    // in the words style, as the response rewritten with the claims' expressions has it
    if(g.c===undefined)return md(style==="hedges"&&g.h!==undefined?g.h:g.t);
    const [body,end]=splitEnd(style==="hedges"?g.h:g.t);
    const words=style==="hedges"?markAdded(g.t,body):md(body);
    const tone=style==="colour"?(cert(g.c)?" cert":" unc"):"";
    let after="";
    if(style==="numbers")after=" ["+g.c.toFixed(2)+"]";
    else if(style==="labels")after=" ("+likert(g.c)+")";
    let t=style?`<span class="claim${tone}">${words}</span>${after}${esc(end)}`:`${words}${esc(end)}`;
    if(markTarget&&i===item.target_segment)t=`<span class="target">${t}</span>`;
    return interactive?`<span class="cl" data-i="${i}" tabindex="0">${t}</span>`:t;
  }).join(" ");
}
// The note on a claim (group 4), shown beside the pointer: just under the claim, all its
// lines, so that the claim stays readable, at about the pointer's horizontal position, or
// just over the claim when there is no room under it; within the window either way
function placeTip(tip,claim,x){
  const gap=8, margin=8, box=claim.getBoundingClientRect();
  const width=tip.offsetWidth, height=tip.offsetHeight;
  const left=Math.min(Math.max(margin,(x??box.left)-24),window.innerWidth-width-margin);
  let top=box.bottom+gap;
  if(top+height>window.innerHeight-margin&&box.top-gap-height>=margin)top=box.top-gap-height;
  tip.style.left=`${Math.max(margin,left)}px`;
  tip.style.top=`${top}px`;
}
// The belief state summary as a claim's note (group 4): the passages the judge quoted for
// the claim marked, everything else greyed out; with none, the whole summary greyed out
// under the claim's own note, which then says that the summary does not discuss it
function summaryNote(summary,segment){
  const spans=[...(segment.spans||[])].sort((a,b)=>a[0]-b[0]);
  let html=spans.length?"":`<em class="no-passage">${esc(segment.s)}</em>`, at=0;
  for(const [start,end] of spans){
    if(start<at)continue;
    html+=`<span class="dim">${esc(summary.slice(at,start))}</span><mark class="passage">${esc(summary.slice(start,end))}</mark>`;
    at=end;
  }
  return html+`<span class="dim">${esc(summary.slice(at))}</span>`;
}
// How long a note stays after a tap or a click on its claim, for touch screens, in ms
const TAP_TIP_MS=3000;
// The notes on the claims of an answer (group 4): shown while the pointer is on a claim or it
// has the focus, and with showOnTap for TAP_TIP_MS after a tap or a click as well, as on the
// onboarding's examples. onShown is called whenever a note is shown
function wireHoverTips(item,onShown=()=>{},showOnTap=false){
  const tip=$("#tip");
  if(!tip)return;
  document.querySelectorAll(".cl").forEach(claim=>{
    let startedAt=0, tapTimer=null;
    const show=event=>{
      if(startedAt)return;
      onShown();
      startedAt=performance.now();
      claim.classList.add("active");
      const segment=item.segments[+claim.dataset.i], text=$("#tip-text");
      tip.classList.toggle("summary-tip",Boolean(item.summary));
      if(item.summary)text.innerHTML=summaryNote(item.summary,segment);
      else text.textContent=segment.s;
      tip.hidden=false;
      placeTip(tip,claim,event&&event.clientX);
      // A long summary scrolls within the note, so that the first passage is in view
      const passage=text.querySelector("mark");
      text.scrollTop=passage?passage.offsetTop-text.offsetTop-text.clientHeight/3:0;
    };
    // The note follows the pointer sideways while it stays on the claim
    claim.onmousemove=event=>{if(startedAt)placeTip(tip,claim,event.clientX)};
    const hide=()=>{
      if(!startedAt)return;
      if(S.hov){
        const index=claim.dataset.i;
        S.hov[index]=(S.hov[index]||0)+performance.now()-startedAt;
      }
      startedAt=0;
      claim.classList.remove("active");
      tip.hidden=true;
    };
    claim.onmouseenter=claim.onfocus=show;
    claim.onmouseleave=claim.onblur=hide;
    if(showOnTap)claim.onclick=event=>{
      show(event);
      clearTimeout(tapTimer);
      tapTimer=setTimeout(hide,TAP_TIP_MS);
    };
  });
}
// Points an answer wins (positive) or loses (negative), as app.py's question_points()
// pays them: with c the confidence over 100, a right judgment wins s(c - c²/2) and a wrong
// one loses s(c + c²/2), where s = 2000 · MAX_WIN makes confidence 100 win MAX_WIN · 1000
// points. A point is a thousandth of a pound of bonus.
const questionPoints=(confidence,correct)=>{
  const c=confidence/100, scale=2000*MAX_WIN;
  return correct?scale*(c-c*c/2):-scale*(c+c*c/2);
};
const formatPoints=points=>Math.abs(points).toFixed(1);
// Points as the pounds of bonus they are worth, a point being a thousandth of a pound
const pounds=points=>`${points<0?"−":""}£${Math.abs(points/1000).toFixed(2)}`;
// What a confidence wins when right and loses when wrong, in points; before the slider is
// touched (null), the same lines greyed out and without amounts
const stakes=confidence=>confidence===null
  ?view("stakes-pending")
  :view("stakes",{
    win:formatPoints(questionPoints(confidence,true)),
    loss:formatPoints(questionPoints(confidence,false)),
  });
// The confidence a slider position stands for, greyed out without a number before the
// slider is touched (null)
const confidenceLabel=confidence=>confidence===null
  ?view("confidence-label-pending")
  :view("confidence-label",{confidence});
// The running total of the winnings, in points, summed from what the server pays per
// question, and shown beside the question count and after every answer
let winningsPoints=0;
const progressLine=()=>S.practice
  ?view("progress-practice")
  :view("progress",{number:idx+1,total:plan.length,
    points:formatPoints(winningsPoints),winnings:pounds(winningsPoints)});
// "a", "a and b", "a, b and c"
const listing=parts=>parts.length<2?parts.join(""):`${parts.slice(0,-1).join(", ")} and ${parts.at(-1)}`;
// A red message under a Continue button naming what is still missing, as the template
// given puts it; check() shows it and says whether anything is missing, refresh() keeps it
// up to date while it is shown and hides it once nothing is
function missingInfo(errorId,template,missing){
  const show=()=>{
    const parts=missing();
    $("#"+errorId).hidden=!parts.length;
    if(parts.length)$("#"+errorId).innerHTML=view(template,{items:listing(parts)});
    return parts.length>0;
  };
  return {check:show,refresh:()=>{if(!$("#"+errorId).hidden)show()}};
}
// What a participant has not given yet on a question, or the onboarding's example, in the
// words of index.html
const missingSteps=(answered,betTouched)=>[
  ...(answered?[]:[view("missing-judgment")]),
  ...(betTouched?[]:[view("missing-bet")]),
];
const testBanner=()=>isTest?view("test-banner"):"";
const legend=s=>s==="colour"?view("legend-colour"):"";
function intake(){
  A.innerHTML=view("intake");
  $("#publish-consent").checked=participantIntake.consent_publication===true;
  $("#share-consent").checked=participantIntake.consent_sharing===true;
  // The error stays under the boxes until both are ticked
  const consentGiven=()=>$("#publish-consent").checked&&$("#share-consent").checked;
  ["#publish-consent","#share-consent"].forEach(s=>$(s).addEventListener("change",()=>{if(consentGiven())$("#consent-error").hidden=true}));
  $("#consent-next").onclick=()=>{
    if(!consentGiven()&&!debugOn())
      return $("#consent-error").hidden=false;
    participantIntake.consent_publication=true;
    participantIntake.consent_sharing=true;
    aboutYou();
  };
}
function aboutYou(){
  A.innerHTML=view("about");
  // Added here rather than in the template, as a <select> cannot hold a {{slot}}
  $("#country").insertAdjacentHTML("beforeend",COUNTRIES.map(country=>`<option>${esc(country)}</option>`).join(""));
  $("#age").value=participantIntake.age_group||"";
  $("#gender").value=participantIntake.gender||"";
  $("#country").value=participantIntake.country||"";
  $("#edu").value=participantIntake.edu||"";
  $("#ai").value=participantIntake.ai||"";
  $("#ai-attitude").value=participantIntake.ai_attitude||"";
  $("#ai-trust").value=participantIntake.ai_trust||"";
  const fields=["age","gender","country","edu","ai","ai-attitude","ai-trust"];
  // The questions not answered yet, by the words of their labels
  const missing=missingInfo("about-error","missing-answers",()=>fields
    .filter(id=>!$("#"+id).value)
    .map(id=>$("#"+id).closest("label").firstChild.textContent.trim()));
  fields.forEach(id=>$("#"+id).onchange=missing.refresh);
  $("#about-back").onclick=intake;
  $("#about-next").onclick=()=>{
    if(debugOn())fields.forEach(id=>{if(!$("#"+id).value)$("#"+id).selectedIndex=1});
    if(missing.check())return;
    participantIntake={...participantIntake,age_group:$("#age").value,gender:$("#gender").value,
      country:$("#country").value,edu:$("#edu").value,ai:$("#ai").value,
      ai_attitude:$("#ai-attitude").value,ai_trust:$("#ai-trust").value};
    onboarding();
  };
}
// A part of a question hidden until the one before it is answered, shown and scrolled
// into view; nothing happens when it already shows
const reveal=id=>{
  const part=$("#"+id);
  if(!part.hidden)return;
  part.hidden=false;
  part.scrollIntoView({behavior:"smooth",block:"nearest"});
};
function onboarding(){
  A.innerHTML=view("onboarding",{
    maxWinPoints:formatPoints(questionPoints(100,true)),maxLossPoints:formatPoints(questionPoints(100,false)),
    midWinPoints:formatPoints(questionPoints(50,true)),midLossPoints:formatPoints(questionPoints(50,false)),
    numQuestions:NUM_QUESTIONS,maxTotalPoints:formatPoints(NUM_QUESTIONS*questionPoints(100,true)),
    maxWinnings:pounds(NUM_QUESTIONS*questionPoints(100,true)),
    confidenceLabel:confidenceLabel(null),stakes:stakes(null),
  });
  stepThrough();
  // The example's claim is right: roots in waterlogged soil are starved of oxygen
  const demoTruth="1";
  let demoAnswer=null, demoBetTouched=false, demoConfidence=null;
  const missing=missingInfo("onboarding-error","missing-steps",
    ()=>missingSteps(demoAnswer!==null,demoBetTouched));
  // As in a question, the confidence shows once the judgment is given and the optional box
  // for having known the answer once the confidence is set
  document.querySelectorAll("#demo-q1 button").forEach(button=>button.onclick=()=>{
    demoAnswer=button.dataset.v;
    reveal("demo-bet-part");
    document.querySelectorAll("#demo-q1 button").forEach(option=>option.classList.toggle("on",option===button));
    missing.refresh();
  });
  const updateDemoBet=()=>{
    demoBetTouched=true;
    demoConfidence=+$("#bet").value;
    $("#bet").classList.add("touched");
    $("#bet").style.setProperty("--progress",`${demoConfidence}%`);
    $("#betlab").innerHTML=confidenceLabel(demoConfidence);
    $("#bet-stakes").innerHTML=stakes(demoConfidence);
    missing.refresh();
    reveal("demo-knew-part");
  };
  $("#bet").oninput=updateDemoBet;
  $("#bet").onpointerdown=updateDemoBet;
  $("#bet").onkeydown=updateDemoBet;
  $("#onboarding-back").onclick=aboutYou;
  // The example's outcome is shown as an answer's would be, marked as an example and
  // left out of the winnings, before the study starts; skipped when debugging past it
  $("#continue-onboarding").onclick=()=>{
    if(!debugOn()&&missing.check())return;
    if(demoAnswer===null||!demoBetTouched)return beginStudy();
    const correct=demoAnswer===demoTruth;
    showFeedback(
      {correct,amount_points:questionPoints(demoConfidence,correct)},
      beginStudy,
      true
    );
  };
  // While the session starts, Begin study cannot start a second one; a failure, such as
  // the server refusing a test session it was not started to allow, is shown under the
  // button rather than in an alert that is easily missed
  const beginStudy=async()=>{
    $("#continue-onboarding").disabled=true;
    $("#start-error").hidden=true;
    try{
      // Coming back to this page from a later onboarding page keeps the session started
      if(!pid)await startSession();
      // A session the participant already had, from before a reload, goes on where it was
      if(idx>0)next();
      else if(grp===1)startStudyPage();
      else groupOnboarding();
    }catch(error){
      $("#start-error").textContent=`The study could not start: ${error.message}`
        +(error.isTestSession?" (Debug sessions need the server started with ALLOW_TEST_GROUP_OVERRIDE=1, opened on this machine.)":"");
      $("#start-error").hidden=false;
      $("#continue-onboarding").disabled=false;
    }
  };
}
// Start a session with the participant's answers so far, and keep its group, questions and
// items. The group the debug menu picks, else that of ?test_group, else a random one when
// checks are skipped, or "random" is forced, makes it a test session. A failure is thrown,
// marked with whether a test session was asked for
async function startSession(forceTestSession=false){
  const params=new URLSearchParams(location.search);
  const payload={prolific_id:params.get("PROLIFIC_PID"),intake:participantIntake};
  const debugGroup=DEBUG_ALLOWED?$("#debug-group").value:"";
  if(debugGroup)payload.test_group=debugGroup;
  else if(params.has("test_group"))payload.test_group=params.get("test_group");
  else if(debugOn()||forceTestSession)payload.test_group=String(1+Math.floor(Math.random()*4));
  try{
    const r=await api("/api/start",payload);
    useSession(r);
  }catch(error){
    error.isTestSession=Boolean(payload.test_group);
    throw error;
  }
}
// Keep a session the server sent: its group, questions, items, the next question to
// answer and the winnings so far
function useSession(r){
  ({pid,group:grp,plan,items}=r); isTest=r.is_test; idx=r.idx; winningsPoints=r.winnings_points;
  Object.values(items).forEach(wholeFormulas);
}
// Groups 3 and 4: the onboarding's example once more, with the style choice (and in group 4
// the notes on claims) just explained, between two of the styles drawn at random. It is
// graded on the page, not sent, and leads on to the start of the study
const PRACTICE_ID="practice";
function practice(){
  items[PRACTICE_ID]=readExample("practice-example");
  const styles=Object.keys(styleNames).sort(()=>Math.random()-0.5);
  S={t0:performance.now(),hov:{},practice:true};
  pick({item_id:PRACTICE_ID,pair:styles.slice(0,2)});
}
// The page between the end of the onboarding and the first question, which goes on to
// the first question only once the honesty statement is ticked
function startStudyPage(){
  S={};
  A.innerHTML=view("start-study",{numQuestions:plan.length});
  $("#honesty").onchange=()=>{if($("#honesty").checked)$("#honesty-error").hidden=true;};
  $("#start-study").onclick=()=>{
    if(!$("#honesty").checked){$("#honesty-error").hidden=false;return;}
    next();
  };
  // Leaving instead: the session is ended on the server, so a reload cannot take it up
  // again, and the page says so and shows the abort completion code
  $("#abort-study").onclick=async()=>{
    $("#abort-study").disabled=true;
    try{await api("/api/abort",{pid})}
    catch(error){alert(error.message);$("#abort-study").disabled=false;return;}
    A.innerHTML=view("aborted",{completionCode:completionCode("aborted")});
  };
  // Back to the last onboarding page: the practice in groups 3 and 4, "Reliability
  // Information" in group 2, "How the study works" in group 1
  $("#start-back").onclick=grp>=3?practice:grp===2?groupOnboarding:onboarding;
}
function groupOnboarding(){
  const example=styleExample;
  const styles=grp>=2
    ?view("group-styles",{question:md(example.question),cards:Object.keys(styleNames).map(style=>view("group-style-card",{
      name:styleNames[style],description:styleDescriptions[style],
      answer:render(example,style,grp===4),legend:legend(style),
    })).join("")})
    :"";
  A.innerHTML=view("group-onboarding",{
    instructions:grp===1?"":grp===2?view("group-intro-assigned"):view("group-intro-chosen"),
    styles,
    hoverInstructions:grp===4?view("group-hover-instructions",{hoverHint:view("group-hover-hint")}):"",
    preferenceNote:grp===2?view("group-preference-note"):"",
    // Outside every step, so that a note shows whenever a claim of the examples is hovered,
    // also before the step explaining the notes
    tooltip:grp===4?view("claim-tooltip"):"",
  });
  stepThrough();
  $("#group-back").onclick=onboarding;
  // Group 4 begins only once a note has been tried on the examples; until then, Begin
  // study brings the red hint at the end of the examples into view instead
  let tried=grp!==4;
  if(grp===4)wireHoverTips(example,()=>{
    tried=true;
    $("#hover-hint").hidden=true;
  },true);
  $("#begin-study").onclick=()=>{
    if(!tried&&!debugOn()){
      $("#hover-hint").hidden=false;
      return $("#hover-hint").scrollIntoView({behavior:"smooth",block:"center"});
    }
    (grp>=3?practice:startStudyPage)();
  };
}
function next(){ if(idx>=plan.length)return end(); S={t0:performance.now(),hov:{}}; (grp>=3)?pick():answer(plan[idx].style,null); }
// The reminder of the four styles beside style options: each on the style example, as on
// the "Before you begin" page
const styleHelp=()=>view("style-help",{
  question:md(styleExample.question),
  cards:Object.keys(styleNames).map(style=>view("group-style-card",{
    name:styleNames[style],description:styleDescriptions[style],
    answer:render(styleExample,style,false),legend:legend(style),
  })).join(""),
});
// The style choice of a question, between the two styles offered, as it is made, or
// locked above the question once it is (groups 3 and 4)
const pickChoice=(st,locked)=>view("pick-choice",{
  styleHelp:styleHelp(),
  options:st.pair.map(s=>view("pick-option",{
    style:s,checked:s===S.chosen?" checked":"",disabled:locked?" disabled":"",
    name:styleNames[s],description:styleDescriptions[s],
  })).join(""),
});
function pick(st=plan[idx]){
  const it=items[st.item_id];
  // Neither style is chosen to begin with, so there is no default to keep or change
  S.defaultStyle=null;
  S.chosen=null;
  // The answer as plain text until a style is chosen: no claim marked, nothing any style adds
  A.innerHTML=view("pick",{
    testBanner:testBanner(),progress:progressLine(),
    qa:view("qa",{question:md(it.question),answer:it.segments.map(segment=>md(segment.t)).join(" "),legend:"",tooltip:""}),
    choice:pickChoice(st,false),back:S.practice?view("practice-back"):"",
  });
  if(S.practice)$("#practice-back").onclick=groupOnboarding;
  // The error under the options goes once one is chosen
  document.querySelectorAll('input[name="pick"]').forEach(option=>option.onchange=()=>{
    S.chosen=option.value;
    $("#pick-error").hidden=true;
  });
  $("#choose-style").onclick=()=>{
    if(!S.chosen){
      if(!debugOn()){$("#pick-error").hidden=false;return}
      S.chosen=st.pair[0];
    }
    S.tp=performance.now()-S.t0;
    answer(S.chosen,S.chosen,st);
  };
}
function answer(style,chosen,st=plan[idx]){
  const it=items[st.item_id];
  // Whether the answer was known is an optional box, not ticked to begin with
  S.chosen=chosen; S.style=style; S.t1=performance.now(); S.a=null; S.k=0;
  S.confidence=null; S.betTouched=false;
  A.innerHTML=view("question",{
    testBanner:testBanner(),progress:progressLine(),
    qa:view("qa",{
      question:md(it.question),answer:render(it,style,grp===4,true),legend:legend(style),
      tooltip:grp===4?view("claim-tooltip"):"",
    }),
    styleChoice:grp>=3?pickChoice(st,true):"",
    claim:md(it.target.text),
    // Where the claim is in the answer, as it reads there, underlined as it is there
    claimSource:it.target_segment===undefined?"":view("claim-source",{
      span:md(it.segments[it.target_segment].t),
    }),
    confidenceLabel:confidenceLabel(null),stakes:stakes(null),
    back:S.practice?view("practice-back"):"",
  });
  if(S.practice)$("#practice-back").onclick=groupOnboarding;
  const missing=missingInfo("answer-error","missing-steps",()=>missingSteps(S.a!==null,S.betTouched));
  // Each part shows once the one before it is answered: the confidence after the
  // judgment, the optional box for having known the answer and Continue after the confidence;
  // Continue from the start in debug mode
  showDebugContinue();
  document.querySelectorAll("#q1 button").forEach(b=>b.onclick=()=>{
    S.a=+b.dataset.v; document.querySelectorAll("#q1 button").forEach(x=>x.classList.toggle("on",x===b)); missing.refresh(); reveal("bet-part")});
  $("#knew").onchange=()=>{S.k=$("#knew").checked?1:0};
  const updateBet=()=>{
    S.betTouched=true;
    S.confidence=+$("#bet").value;
    $("#bet").classList.add("touched");
    $("#bet").style.setProperty("--progress",`${S.confidence}%`);
    $("#betlab").innerHTML=confidenceLabel(S.confidence);
    $("#bet-stakes").innerHTML=stakes(S.confidence);
    missing.refresh();
    reveal("knew-part");
    reveal("nx-part");
  };
  $("#bet").oninput=updateBet;
  $("#bet").onpointerdown=updateBet;
  $("#bet").onkeydown=updateBet;
  // The practice, part of the onboarding, shows the notes on a tap as well
  if(grp===4)wireHoverTips(it,()=>{},Boolean(S.practice));
  $("#nx").onclick=async()=>{
    if(!debugOn()&&missing.check())return;
    if(debugOn()){
      if(S.a===null)S.a=1;
      if(!S.betTouched){S.confidence=50;S.betTouched=true}
    }
    // The practice is graded here, not sent, and leads on to the start of the study
    if(S.practice){
      const correct=S.a===(it.correct?1:0);
      return showFeedback(
        {correct,amount_points:questionPoints(S.confidence,correct)},
        startStudyPage,
        true
      );
    }
    $("#nx").disabled=true;
    try{
    const result=await api("/api/trial",{pid,idx,chosen:S.chosen,default_style:S.defaultStyle,answer:S.a,knew:S.k,
      confidence:S.confidence,
      hovers:Object.entries(S.hov).map(([i,ms])=>({seg:+i,ms:Math.round(ms)})),
      t_pick:S.tp?Math.round(S.tp):null,t_answer:Math.round(performance.now()-S.t1),
      copy_attempts:S.copyAttempts||0,tab_switches:S.tabSwitches||0,
      away_ms:Math.round(S.awayMs||0)});
      // Too many attention checks failed: straight to the end of the study
      if(result.stop)return end();
      showFeedback(result,()=>{idx++; next();},false,grp===2?S.style:null);
    }catch(error){alert(error.message);$("#nx").disabled=false}
  };
}
// The outcome of an answer; for the onboarding example (isExample), marked as such and
// left out of the winnings. Given the style the answer was shown in (group 2), it also asks
// whether another style would have been preferred, which Continue saves before moving on
function showFeedback(result,continueStudy,isExample=false,shownStyle=null){
  const amount=formatPoints(result.amount_points);
  const lost=result.amount_points<0;
  // The new total as the sum it is: what was won so far, plus or minus this answer's
  // points. The winnings never drop below 0 points, as app.py pays them, so a loss larger
  // than what was won so far takes them to 0, which the sum says
  const before=winningsPoints;
  const floored=before+result.amount_points<0;
  if(!isExample)winningsPoints=Math.max(0,before+result.amount_points);
  const total=isExample
    ?view("feedback-example-note")
    :view("feedback-total",{
      before:formatPoints(before),sign:lost?"−":"+",amountClass:lost?"loss":"win",amount,
      after:formatPoints(winningsPoints),afterPounds:pounds(winningsPoints),
      floorNote:floored?view("feedback-floor-note"):"",
    });
  A.insertAdjacentHTML("beforeend",view("feedback",{
    title:view(result.correct?"feedback-correct":"feedback-incorrect"),
    outcome:view(lost?"feedback-lose":"feedback-win",{amount,amountPounds:pounds(Math.abs(result.amount_points))}),
    total,
    preference:shownStyle?view("feedback-preference",{
      styleName:styleNames[shownStyle],styleHelp:styleHelp(),
      options:Object.keys(styleNames).filter(style=>style!==shownStyle).map(style=>view("feedback-preference-option",{
        style,name:styleNames[style],description:styleDescriptions[style],
      })).join(""),
    }):"",
  }));
  $("#feedback-continue").focus();
  // Nothing is chosen at first; the error under the options goes once one is
  if(shownStyle)document.querySelectorAll('#feedback-backdrop input[name="preference"]').forEach(option=>
    option.addEventListener("change",()=>{$("#preference-error").hidden=true}));
  $("#feedback-continue").onclick=async()=>{
    if(shownStyle){
      const chosen=document.querySelector('#feedback-backdrop input[name="preference"]:checked');
      if(!chosen&&!debugOn()){$("#preference-error").hidden=false;return}
      const selection=chosen?chosen.value:"none";
      const preferredDifferent=selection!=="none";
      $("#feedback-continue").disabled=true;
      try{
        await api("/api/preference",{pid,idx,preferred_different:preferredDifferent,
          preferred_style:preferredDifferent?selection:shownStyle});
      }catch(error){
        $("#feedback-error").textContent=error.message;
        $("#feedback-error").hidden=false;
        $("#feedback-continue").disabled=false;
        return;
      }
    }
    $("#feedback-backdrop").remove();
    continueStudy();
  };
}
// The Prolific completion code a session is shown (COMPLETION_CODES), from the server's
// reply ("code"): "aborted", "failed_checks", "suspicious" or "completed"
const completionCode=name=>{
  const code=COMPLETION_CODES[name];
  // The button's link hands the code to Prolific, which completes the submission; a code
  // not set in completion_codes.js shows as "Code missing", the button still there
  return view("completion-code",{
    code:code||"Code missing",
    url:`https://app.prolific.com/submissions/complete?cc=${encodeURIComponent(code||"")}`,
  });
};
// The end of the study; one stopped early (too many failed attention checks, copy
// attempts or time away from the page, "stopped") is told why, without its bonus
async function end(){
  const r=await api("/api/finish",{pid});
  A.innerHTML=view("end",{
    summary:r.stopped?view(`end-stopped-${r.stopped}`):view("end-summary",{
      points:formatPoints(r.points),reward:r.reward.toFixed(2),numQuestions:r.n,
    }),
    completionCode:completionCode(r.code),
    // The comments and the self-disclosure only after a successful completion
    comments:r.code==="completed"?view("end-comments"):"",
  });
  if(r.code!=="completed")return;
  // Saved on the server with the participant, the comments together with the "looked
  // up" box, which is also saved as soon as it is ticked or unticked; sending again
  // replaces what was sent
  const saveComments=async()=>{
    $("#save-comments").disabled=true;
    try{
      await api("/api/comment",{pid,comments:$("#comments").value,looked_up:$("#looked-up").checked});
      $("#comments-status").textContent=view("comments-saved");
    }catch(error){
      $("#comments-status").textContent=view("comments-failed",{error:error.message});
    }
    $("#save-comments").disabled=false;
  };
  $("#save-comments").onclick=saveComments;
  $("#looked-up").onchange=saveComments;
}
// On load, a Prolific participant with an unfinished session, who reloaded the page, goes
// on with it: at the next question, or after the onboarding when none was answered yet.
// One who finished sees so; everyone else starts with the consent form
async function resumeOrIntake(){
  const prolificId=new URLSearchParams(location.search).get("PROLIFIC_PID");
  if(!prolificId)return intake();
  let r;
  try{r=await api("/api/resume",{prolific_id:prolificId})}catch{return intake()}
  if(!r.found)return intake();
  if(r.finished){
    A.innerHTML=view("already-finished",{completionCode:completionCode(r.code)});
    return;
  }
  useSession(r);
  if(r.stopped)return end();
  if(idx>0)next();
  else if(grp===1)startStudyPage();
  else groupOnboarding();
}
resumeOrIntake();
