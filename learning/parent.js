(() => {
  "use strict";
  const API_URL = "https://andrix-learning-api.ariiskii13.workers.dev/api/parent/attempts";
  const loginPanel=document.querySelector("#login-panel"), resultsPanel=document.querySelector("#results-panel"), loginForm=document.querySelector("#login-form"), tokenInput=document.querySelector("#parent-token"), status=document.querySelector("#results-status"), attemptsBody=document.querySelector("#attempts-body"), detailPanel=document.querySelector("#attempt-detail"), detailTitle=document.querySelector("#detail-title"), detailContent=document.querySelector("#detail-content"), analytics=document.querySelector("#parent-analytics");
  let parentToken="";
  const formatDate=(v)=>v?new Date(v).toLocaleString("ru-RU",{dateStyle:"short",timeStyle:"short"}):"—";
  const esc=(v)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function renderAnalytics(rows){
    const done=rows.filter(x=>x.status==="completed"), full=done.filter(x=>x.source==="full"&&!x.category_id&&!x.assessment_id), categories=done.filter(x=>x.source==="category"||(x.category_id&&x.source!=="review")), reviews=done.filter(x=>x.source==="review"), assessments=done.filter(x=>x.source==="assessment"||x.assessment_id);
    const recent=[...full].sort((a,b)=>new Date(a.completed_at)-new Date(b.completed_at)).slice(-10), errors=new Map();
    for(const a of done) for(const ans of a.answers||[]) if(Number(ans.is_correct)===0&&ans.selected_answer){const e=errors.get(ans.question_id)||{question:ans.question_text,count:0};e.count++;errors.set(ans.question_id,e);}
    const top=[...errors.values()].filter(x=>x.count>1).sort((a,b)=>b.count-a.count).slice(0,8);
    analytics.innerHTML=`<section class="parent-analytics"><article class="parent-metric"><strong>${full.length}</strong><span>полных тестов</span></article><article class="parent-metric"><strong>${categories.length}</strong><span>тестов по категориям</span></article><article class="parent-metric"><strong>${reviews.length}</strong><span>работ над ошибками</span></article><article class="parent-metric"><strong>${assessments.length}</strong><span>проверочных работ</span></article></section>
    <section class="parent-panel parent-report"><h2>Динамика полных тестов</h2>${recent.length?`<div class="parent-chart">${recent.map(a=>`<div class="parent-chart-item"><strong>${Number(a.percent)||0}%</strong><span class="parent-chart-bar" style="height:${Math.max(4,Number(a.percent)||0)}px"></span><small>${esc(formatDate(a.completed_at).split(",")[0])}</small></div>`).join("")}</div>`:'<p class="parent-muted">Полных тестов пока нет.</p>'}</section>
    <section class="parent-panel parent-report"><h2>Повторяющиеся ошибки</h2>${top.length?`<div class="parent-report-list">${top.map(x=>`<div><strong>${esc(x.question)}</strong><br><small>Неправильный ответ ${x.count} раза</small></div>`).join("")}</div>`:'<p class="parent-muted">Повторяющихся ошибок пока нет.</p>'}</section>`;
  }
  async function loadAttempts(){
    status.textContent="Загружаем результаты…";attemptsBody.replaceChildren();detailPanel.hidden=true;
    try{
      const response=await fetch(API_URL,{headers:{Authorization:`Bearer ${parentToken}`}}),data=await response.json();
      if(response.status===401)throw new Error("Токен не принят. Проверьте PARENT_TOKEN в Cloudflare.");
      if(!response.ok)throw new Error(data.error||`Ошибка HTTP ${response.status}`);
      const rows=Array.isArray(data.attempts)?data.attempts:[];
      renderAnalytics(rows);status.textContent=rows.length?`Всего попыток: ${rows.length}`:"Завершённых попыток пока нет.";
      rows.forEach(a=>{
        const tr=document.createElement("tr"),cells=[formatDate(a.completed_at),a.paragraph_title||a.paragraph_id||"—",a.source==="review"?"Работа над ошибками":a.source==="assessment"||a.assessment_id?"Проверочная работа":a.source==="category"||a.category_id?a.category_id||"Тест категории":"Полный тест",`${a.percent??0}%`,`${a.correct_count??0} / ${a.total_questions??0}`];
        cells.forEach(v=>{const td=document.createElement("td");td.textContent=v;tr.append(td);});
        const td=document.createElement("td"),btn=document.createElement("button");btn.type="button";btn.textContent="Ответы";btn.addEventListener("click",()=>showAttempt(a));td.append(btn);tr.append(td);attemptsBody.append(tr);
      });
    }catch(e){status.textContent=e.message||"Не удалось загрузить результаты.";}
  }
  function showAttempt(a){
    detailTitle.textContent=`${a.paragraph_title||a.paragraph_id} · ${a.percent??0}%`;detailContent.replaceChildren();
    (a.answers||[]).forEach((ans,i)=>{
      const article=document.createElement("article");article.className="answer-row";
      const q=document.createElement("strong");q.textContent=`${i+1}. ${ans.question_text}`;
      const parse=v=>{try{return JSON.parse(v||"[]");}catch{return[];}};
      const opts=parse(ans.options_snapshot),selected=parse(ans.selected_answer),correct=parse(ans.correct_answer);
      const names=ids=>ids.map(id=>opts.find(o=>o.id===id)?.text||id).join(", ")||"Нет ответа";
      const s=document.createElement("p");s.textContent="Ответ ребёнка: "+names(selected);s.className=!selected.length?"answer-skipped":Number(ans.is_correct)===1?"answer-correct":"answer-wrong";
      const c=document.createElement("p");c.textContent="Правильный ответ: "+names(correct);article.append(q,s,c);
      if(ans.explanation_snapshot){const p=document.createElement("p");p.textContent="Пояснение: "+ans.explanation_snapshot;article.append(p);}
      detailContent.append(article);
    });
    detailPanel.hidden=false;detailPanel.scrollIntoView({behavior:"smooth",block:"start"});
  }
  loginForm.addEventListener("submit",async e=>{e.preventDefault();parentToken=tokenInput.value.trim();if(!parentToken)return;loginPanel.hidden=true;resultsPanel.hidden=false;await loadAttempts();if(status.textContent.startsWith("Токен не принят")){resultsPanel.hidden=true;loginPanel.hidden=false;tokenInput.focus();}});
  document.querySelector("#refresh-button").addEventListener("click",loadAttempts);
})();
